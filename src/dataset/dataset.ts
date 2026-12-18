import {
	type AsyncDuckDBConnection,
	DuckDBDataProtocol,
} from "@duckdb/duckdb-wasm";
import { type RecordBatch, Table } from "apache-arrow";
import { type Ref, ref } from "vue";
import { getEngine } from "../duckdb/engine";
import type { RemoteFile } from "../duckdb/workerPrelude";
import {
	type Column,
	containsText,
	findColumns,
	findPidColumn,
	findSizeColumn,
	findTitleColumn,
} from "./columns";
import { explainError, isDownloadError } from "./errors";
import { findLinkColumns, profileColumns } from "./profile";
import { quoteIdentifier, quoteText } from "./sql";
import { toValue, type Value } from "./values";

export interface Dataset extends Description {
	name: string;
	file: Blob | RemoteFile;
	size: number;
	/** Bytes fetched so far if the file is read in pieces, otherwise `null`. */
	loaded: Ref<number> | null;
	/** SQL table expression for the file; can change, so do not keep it. */
	readonly source: string;
	/** Runs one query at a time; a running one can be cancelled. */
	query(sql: string): Promise<Table>;
	/** Makes the running query fail. */
	cancelQuery(): void;
	/** Reads all columns of a row, also while another query is running. */
	readEntry(rowNumber: number): Promise<{ [column: string]: Value }>;
	/** Reads the `linkColumns` of some rows, by row number. */
	readLinkColumns(
		rowNumbers: number[],
	): Promise<Map<number, { [column: string]: Value }>>;
	close(): Promise<void>;
}

interface Description {
	rowCount: number;
	/** `null` when the file is plain Parquet without GeoParquet metadata. */
	geoVersion: string | null;
	/** All simple columns that differ between rows. */
	columns: Column[];
	facets: Column[];
	titleColumn: Column | undefined;
	/** Bytes of all files of an entry, shown as a badge. */
	sizeColumn: Column | undefined;
	/** Persistent identifier of an entry, shown as a link to its resolver. */
	pidColumn: Column | undefined;
	/** SQL select list for showing all columns of an entry. */
	entryColumns: string;
	/** Names of the columns that may contain web addresses. */
	linkColumns: string[];
	/** Names of the columns that may contain `file://` addresses. */
	pathColumns: string[];
}

interface GeoMetadata {
	version?: string;
	columns?: Record<
		string,
		{ covering?: { bbox?: Record<string, string[]> } } | undefined
	>;
}

const GEOMETRY_PREVIEW_LENGTH = 1000;

/** Columns that only describe the file format; shown in the details only. */
const IGNORED_COLUMNS = ["stac_extensions"];

let fileCounter = 0;

export async function openDataset(
	name: string,
	file: Blob | RemoteFile,
): Promise<Dataset> {
	const engine = await getEngine();
	const { db } = engine;
	const loaded = file instanceof Blob ? null : ref(0);
	engine.onTransfer = (bytes) => {
		if (loaded) loaded.value += bytes;
	};
	if (!(file instanceof Blob)) engine.announceRemoteFile(file);

	const fileNames: string[] = [];
	const register = async () => {
		const fileName = `dataset-${++fileCounter}.parquet`;
		if (file instanceof Blob) {
			const protocol = DuckDBDataProtocol.BROWSER_FILEREADER;
			await db.registerFileHandle(fileName, file, protocol, true);
		} else {
			const protocol = DuckDBDataProtocol.HTTP;
			await db.registerFileURL(fileName, file.url, protocol, false);
		}
		fileNames.unshift(fileName);
	};
	const currentFile = () => quoteText(fileNames[0] ?? "");
	await register();

	// A connection handles one query at a time, so entries get their own.
	const connection = await db.connect();
	const entryConnection = await db.connect();
	let running: Promise<unknown> = Promise.resolve();

	/**
	 * When a download fails, DuckDB keeps the incomplete piece in its caches, and
	 * later queries would read garbage. Under a new name, the file starts afresh.
	 */
	const recover = async (error: unknown): Promise<never> => {
		if (isDownloadError(error)) {
			await register();
			await connection.cancelSent();
		}
		throw error;
	};
	const query = (sql: string) => {
		const result = runQuery(connection, sql).catch(recover);
		running = result.catch(() => {});
		return result;
	};
	const close = async () => {
		await connection.cancelSent();
		// A cancelled query keeps using the file until the next one replaces it,
		// and DuckDB refuses to let go of files in use.
		await running;
		await connection.query("SELECT 1");
		await Promise.all([connection.close(), entryConnection.close()]);
		for (const fileName of fileNames) await db.dropFile(fileName);
	};

	try {
		const description = await describe(query, currentFile());
		return {
			...description,
			name,
			file,
			size: file.size,
			loaded,
			get source() {
				return tableSource(currentFile());
			},
			query,
			cancelQuery: () => void connection.cancelSent(),
			readEntry: (rowNumber) =>
				readRows(
					entryConnection,
					`SELECT ${description.entryColumns} FROM ${tableSource(currentFile())} WHERE file_row_number = ${rowNumber}`,
				)
					.then((rows) => rows.get(rowNumber) ?? {})
					.catch(recover),
			readLinkColumns: (rowNumbers) =>
				readRows(
					entryConnection,
					`SELECT ${["file_row_number", ...description.linkColumns.map(quoteIdentifier)].join(", ")} FROM ${tableSource(currentFile())} WHERE file_row_number IN (${rowNumbers.join(", ")})`,
				).catch(recover),
			close,
		};
	} catch (error) {
		await close();
		const reason = fileNames.reduce(
			(text, fileName) => text.replaceAll(fileName, name),
			explainError(error),
		);
		throw new Error(`This file could not be read. ${reason}`);
	}
}

/** SQL table expression for a file, including `file_row_number`. */
function tableSource(file: string): string {
	return `read_parquet(${file}, file_row_number = true)`;
}

/** Unlike `connection.query`, this lets DuckDB handle cancellations. */
async function runQuery(
	connection: AsyncDuckDBConnection,
	sql: string,
): Promise<Table> {
	const reader = await connection.send(sql);
	const batches: RecordBatch[] = [];
	for await (const batch of reader) batches.push(batch);
	return new Table(reader.schema, batches);
}

async function describe(
	query: Dataset["query"],
	file: string,
): Promise<Description> {
	const source = tableSource(file);
	const geo = await readGeoMetadata(query, file);

	const types = await query(
		`SELECT column_name AS name FROM (DESCRIBE SELECT * FROM ${source}) WHERE column_type LIKE 'GEOMETRY%'`,
	);
	const geometries = types.toArray().map((row) => String(row.name));
	const counts = await query(
		`SELECT num_rows AS row_count FROM parquet_file_metadata(${file})`,
	);
	// DuckDB fails to hand out geometries in its default coordinate system.
	const others =
		geometries.length > 0
			? `* EXCLUDE (${geometries.map(quoteIdentifier).join(", ")})`
			: "*";
	const { schema } = await query(`SELECT ${others} FROM ${source} LIMIT 0`);
	const ignored = new Set([
		"file_row_number",
		...IGNORED_COLUMNS,
		...geometries,
		...Object.keys(geo?.columns ?? {}),
		...boundingBoxColumns(geo),
	]);
	const textColumns = schema.fields
		.filter((field) => !ignored.has(field.name) && containsText(field))
		.map((field) => field.name);
	const linkColumns = await findLinkColumns(query, file, textColumns);
	const pathColumns = await findLinkColumns(query, file, textColumns, [
		"file:",
		"file:~",
	]);
	const simpleColumns = findColumns(schema, ignored);
	const profiled = await profileColumns(query, file, source, simpleColumns);
	const columns = profiled.filter((column) => column.varies);

	return {
		rowCount: Number(counts.get(0)?.row_count ?? 0),
		geoVersion: geo ? (geo.version ?? "unknown") : null,
		columns,
		// Choices come first: they are quicker to use than ranges.
		facets: [
			...columns.filter((column) => !column.range && !column.identifier),
			...columns.filter((column) => column.range),
		],
		titleColumn: findTitleColumn(columns),
		sizeColumn: findSizeColumn(profiled),
		pidColumn: findPidColumn(profiled),
		entryColumns: selectEntryColumns(geometries),
		linkColumns,
		pathColumns,
	};
}

async function readGeoMetadata(
	query: Dataset["query"],
	file: string,
): Promise<GeoMetadata | null> {
	const table = await query(
		`SELECT decode(value) AS value FROM parquet_kv_metadata(${file}) WHERE key = 'geo'::BLOB`,
	);
	const json = table.get(0)?.value;
	return typeof json === "string" ? JSON.parse(json) : null;
}

/** Columns that only repeat the geometry's extent, to speed up map queries. */
function boundingBoxColumns(geo: GeoMetadata | null): string[] {
	const declared = Object.values(geo?.columns ?? {}).flatMap((column) =>
		Object.values(column?.covering?.bbox ?? {}).map((path) => path[0] ?? ""),
	);
	return ["bbox", ...declared];
}

/** Geometries can be huge, so only the start of their WKT text is read. */
function selectEntryColumns(geometries: string[]): string {
	if (geometries.length === 0) return "*";
	const previews = geometries.map((geometry) => {
		const id = quoteIdentifier(geometry);
		const text = `${id}::VARCHAR`;
		return `CASE WHEN length(${text}) > ${GEOMETRY_PREVIEW_LENGTH} THEN left(${text}, ${GEOMETRY_PREVIEW_LENGTH}) || '…' ELSE ${text} END AS ${id}`;
	});
	return `* REPLACE (${previews.join(", ")})`;
}

/** Runs a query that includes `file_row_number` and returns the rows by it. */
async function readRows(
	connection: AsyncDuckDBConnection,
	sql: string,
): Promise<Map<number, { [column: string]: Value }>> {
	const table = await connection.query(sql);
	const fields = table.schema.fields.filter(
		(field) => field.name !== "file_row_number",
	);
	return new Map(
		table
			.toArray()
			.map((row) => [
				Number(row.file_row_number),
				Object.fromEntries(
					fields.map((field) => [
						field.name,
						toValue(row[field.name], field.type),
					]),
				),
			]),
	);
}
