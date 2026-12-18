import type { Column } from "./dataset/columns";
import type { Filters } from "./dataset/filters";

/** Python string literal for a text. */
export function quotePython(text: string): string {
	return JSON.stringify(text);
}

export interface PythonQuery {
	/** Lines of a Python dict from column names to the values to keep. */
	lines: string[];
	/** Ids of filtered columns that the query leaves out. */
	omitted: string[];
}

/**
 * Turns the value filters on top-level columns into a dict for an `IN` query.
 * Ranges, nested columns and "no value" have no counterpart there.
 */
export function pythonQuery(filters: Filters, columns: Column[]): PythonQuery {
	const entries: [string, string[]][] = [];
	const omitted: string[] = [];
	for (const [id, filter] of Object.entries(filters)) {
		const column = columns.find((candidate) => candidate.id === id);
		const values =
			filter.kind === "values"
				? filter.selected.filter((value) => value !== null)
				: [];
		if (column?.path.length !== 1 || values.length === 0) {
			omitted.push(id);
			continue;
		}
		if (
			values.length < (filter.kind === "values" ? filter.selected.length : 0)
		) {
			omitted.push(`${id} (no value)`);
		}
		entries.push([id, values]);
	}
	const width = Math.max(
		0,
		...entries.map(([id]) => quotePython(id).length + 1),
	);
	const lines = entries.map(
		([id, values]) =>
			`${`${quotePython(id)}:`.padEnd(width)} [${values.map(quotePython).join(", ")}],`,
	);
	return { lines, omitted };
}
