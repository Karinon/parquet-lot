import type { Table } from "apache-arrow";
import type { Column, SchemaColumn } from "./columns";
import { quoteText } from "./sql";

/** Whole numbers spanning at most this many values are offered as choices. */
const MAX_INTEGER_CHOICES = 12;
/** Text columns with a larger share of unique values count as identifiers. */
const IDENTIFIER_RATIO = 0.5;
const MIN_IDENTIFIER_VALUES = 20;
const SAMPLE_ROWS = 10_000;

interface Statistics {
	bytes: number;
	varies: boolean;
	/** Difference between the largest and the smallest number. */
	span: number;
}

/**
 * Finds out how each column is best presented. To avoid reading a possibly huge
 * file, this only uses the statistics in its footer and a sample of rows.
 */
export async function profileColumns(
	query: (sql: string) => Promise<Table>,
	file: string,
	source: string,
	columns: SchemaColumn[],
): Promise<Column[]> {
	const statistics = await readStatistics(query, file);
	const identifiers = await findIdentifiers(query, source, columns);
	return columns.map((column) => {
		const { bytes, varies, span } = findStatistics(statistics, column);
		return {
			...column,
			bytes,
			varies,
			identifier: identifiers.has(column.id),
			range:
				column.kind === "integer"
					? !(span < MAX_INTEGER_CHOICES)
					: ["number", "date", "timestamp", "timestamptz"].includes(
							column.kind,
						),
		};
	});
}

/** Combines the statistics of all parts of the file, by column path. */
async function readStatistics(
	query: (sql: string) => Promise<Table>,
	file: string,
): Promise<Map<string, Statistics>> {
	// A column is constant only if the statistics prove it. Missing or shortened
	// ones do not, nor does a mix of values and nulls.
	const table = await query(
		`WITH chunks AS (
			SELECT
				path_in_schema AS path,
				total_compressed_size AS bytes,
				row_group_num_rows AS rows,
				num_values AS items,
				stats_null_count AS nulls,
				coalesce(stats_min_value, stats_min) AS low,
				coalesce(stats_max_value, stats_max) AS high,
				coalesce(min_is_exact, true) AND coalesce(max_is_exact, true) AS exact
			FROM parquet_metadata(${file})
		)
		SELECT
			path,
			sum(bytes)::DOUBLE AS bytes,
			coalesce(
				bool_and(items = rows)
				AND (
					bool_and(nulls = items)
					OR (bool_and(nulls = 0 AND exact AND low = high) AND min(low) = max(low))
				),
				false
			) AS constant,
			max(try_cast(high AS DOUBLE)) - min(try_cast(low AS DOUBLE)) AS span
		FROM chunks GROUP BY path`,
	);
	return new Map(
		table.toArray().map((row) => [
			String(row.path),
			{
				bytes: Number(row.bytes),
				varies: row.constant !== true,
				span: row.span === null ? Number.POSITIVE_INFINITY : Number(row.span),
			},
		]),
	);
}

/**
 * Names the top-level columns that may contain web addresses. The smallest and
 * largest text in the footer rule out most of the others.
 */
export async function findLinkColumns(
	query: (sql: string) => Promise<Table>,
	file: string,
	names: string[],
	/** Range of texts the links start with, such as "http:" to "https:~". */
	scheme: [string, string] = ["http:", "https:~"],
): Promise<string[]> {
	const [first, last] = scheme.map(quoteText);
	const table = await query(
		`SELECT DISTINCT path_in_schema AS path FROM parquet_metadata(${file})
		WHERE coalesce(stats_min_value, stats_min, '') <= ${last}
			AND coalesce(stats_max_value, stats_max, '~') >= ${first}`,
	);
	const paths = table.toArray().map((row) => String(row.path));
	return names.filter((name) =>
		paths.some((path) => path === name || path.startsWith(`${name}, `)),
	);
}

function findStatistics(
	statistics: Map<string, Statistics>,
	column: SchemaColumn,
): Statistics {
	const path = column.path.join(", ");
	const exact = statistics.get(path);
	if (exact) return exact;
	// Lists are stored as "tags, list, element" or similar.
	for (const [key, value] of statistics) {
		if (column.kind === "list" && key.startsWith(`${path}, `)) return value;
	}
	return { bytes: 0, varies: true, span: Number.POSITIVE_INFINITY };
}

async function findIdentifiers(
	query: (sql: string) => Promise<Table>,
	source: string,
	columns: SchemaColumn[],
): Promise<Set<string>> {
	const candidates = columns.filter(
		({ kind }) => kind === "text" || kind === "list",
	);
	if (candidates.length === 0) return new Set();
	const samples = candidates.map(
		({ expression }, index) => `${expression} AS c${index}`,
	);
	const shares = candidates.map(
		(_, index) =>
			`approx_count_distinct(c${index}) > greatest(${MIN_IDENTIFIER_VALUES}, count(c${index}) * ${IDENTIFIER_RATIO}) AS c${index}`,
	);
	const table = await query(
		`SELECT ${shares.join(", ")} FROM (SELECT ${samples.join(", ")} FROM ${source} LIMIT ${SAMPLE_ROWS})`,
	);
	const row = table.get(0);
	return new Set(
		candidates
			.filter((_, index) => row?.[`c${index}`] === true)
			.map((column) => column.id),
	);
}
