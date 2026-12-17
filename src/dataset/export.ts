import { DuckDBDataProtocol } from "@duckdb/duckdb-wasm";
import { startEngine } from "../duckdb/engine";
import type { RemoteFile } from "../duckdb/workerPrelude";
import type { Dataset } from "./dataset";
import { quoteText, whereClause } from "./sql";

/**
 * DuckDB builds the new file in memory, which takes several times its size and
 * fails from about 750 MB on. This limit also leaves room for wrong estimates.
 */
export const MAX_EXPORT_SIZE = 250_000_000;

/** DuckDB's default, and the smallest number of rows it handles at once. */
const MAX_ROW_GROUP_SIZE = 122_880;
const MIN_ROW_GROUP_SIZE = 2048;

/** Metadata written by other software about the exact layout of its file. */
const LAYOUT_METADATA = ["ARROW:schema", "pandas"];

const SOURCE = "source.parquet";
const RESULT = "result.parquet";

/** Assumes that entries are about equally large. */
export function estimateExportSize(dataset: Dataset, entries: number): number {
	return (dataset.size / dataset.rowCount) * entries;
}

/**
 * Writes the rows that meet all conditions to a new Parquet file, with all their
 * columns. This happens in a DuckDB of its own: searching goes on meanwhile,
 * cancelling takes effect at once, and all the memory is freed at the end.
 */
export async function exportRows(
	file: Blob | RemoteFile,
	conditions: string[],
	onTransfer: (bytes: number) => void,
	signal: AbortSignal,
): Promise<Blob> {
	const engine = await startEngine();
	const aborted = new Promise<never>((_, reject) => {
		const abort = () => reject(signal.reason);
		if (signal.aborted) abort();
		else signal.addEventListener("abort", abort, { once: true });
	});
	engine.onTransfer = onTransfer;
	try {
		return await Promise.race([write(), aborted]);
	} finally {
		engine.stop();
	}

	async function write(): Promise<Blob> {
		const { db } = engine;
		if (file instanceof Blob) {
			const protocol = DuckDBDataProtocol.BROWSER_FILEREADER;
			await db.registerFileHandle(SOURCE, file, protocol, true);
		} else {
			engine.announceRemoteFile(file);
			const protocol = DuckDBDataProtocol.HTTP;
			await db.registerFileURL(SOURCE, file.url, protocol, false);
		}
		const connection = await db.connect();
		const source = quoteText(SOURCE);

		const metadataTable = await connection.query(
			`SELECT decode(key) AS key, try(decode(value)) AS value FROM parquet_kv_metadata(${source})`,
		);
		const metadata = new Map<string, string>();
		for (const { key, value } of metadataTable.toArray()) {
			if (value !== null && !LAYOUT_METADATA.includes(key)) {
				metadata.set(key, key === "geo" ? subsetGeoMetadata(value) : value);
			}
		}
		if (metadata.has("geo")) {
			// Copy geometries as they are. DuckDB would otherwise write its own
			// metadata, without details such as the bounding box columns.
			await connection.query("SET enable_geoparquet_conversion = false");
		}

		const groups = await connection.query(
			`SELECT max(row_group_num_rows)::INTEGER AS size FROM parquet_metadata(${source})`,
		);
		const rowGroupSize = Math.min(
			Math.max(groups.get(0)?.size ?? 0, MIN_ROW_GROUP_SIZE),
			MAX_ROW_GROUP_SIZE,
		);
		const options = [
			"FORMAT parquet",
			"COMPRESSION zstd",
			`ROW_GROUP_SIZE ${rowGroupSize}`,
		];
		if (metadata.size > 0) {
			const entries = [...metadata].map(
				([key, value]) => `${quoteText(key)}: ${quoteText(value)}`,
			);
			options.push(`KV_METADATA {${entries.join(", ")}}`);
		}
		await connection.query(
			`COPY (SELECT * FROM read_parquet(${source}) ${whereClause(conditions)})
			TO ${quoteText(RESULT)} (${options.join(", ")})`,
		);
		const content = await db.copyFileToBuffer(RESULT);
		return new Blob([content as Uint8Array<ArrayBuffer>], {
			type: "application/vnd.apache.parquet",
		});
	}
}

/** Removes the extent of the geometries, which is different for a subset. */
function subsetGeoMetadata(json: string): string {
	const geo = JSON.parse(json);
	for (const column of Object.values<{ bbox?: number[] }>(geo.columns ?? {})) {
		delete column.bbox;
	}
	return JSON.stringify(geo);
}
