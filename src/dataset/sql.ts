import type { Column } from "./columns";
import type { Filter, Filters } from "./filters";
import { isNumber, type Selection } from "./selection";

export function quoteIdentifier(name: string): string {
	return `"${name.replaceAll('"', '""')}"`;
}

export function quoteText(value: string): string {
	return `'${value.replaceAll("'", "''")}'`;
}

/** SQL for a column, reaching into structs where the path has several parts. */
export function columnExpression(path: string[]): string {
	const [root = "", ...fields] = path;
	return fields.reduce(
		(expression, field) => `struct_extract(${expression}, ${quoteText(field)})`,
		quoteIdentifier(root),
	);
}

/**
 * Combines filters with AND. Pass `except` to leave one column's own filter
 * out, so its facet keeps showing the alternatives to what is selected.
 */
export function filterConditions(
	columns: Column[],
	filters: Filters,
	except?: string,
): string[] {
	return columns.flatMap((column) => {
		const filter = filters[column.id];
		return filter && column.id !== except
			? filterCondition(column, filter)
			: [];
	});
}

export function whereClause(conditions: string[]): string {
	return conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
}

function filterCondition(column: Column, filter: Filter): string[] {
	return filter.kind === "values"
		? valuesCondition(column, filter.selected)
		: rangeCondition(column, filter.min, filter.max);
}

function valuesCondition(
	column: Column,
	selected: (string | null)[],
): string[] {
	if (selected.length === 0) return [];
	const values = selected.filter((value) => value !== null).map(quoteText);
	const alternatives: string[] = [];
	if (values.length > 0) {
		const list = values.join(", ");
		alternatives.push(
			column.kind === "list"
				? `list_has_any(${column.expression}::VARCHAR[], [${list}])`
				: `${column.expression}::VARCHAR IN (${list})`,
		);
	}
	if (selected.includes(null)) {
		alternatives.push(`${column.expression} IS NULL`);
	}
	return [`(${alternatives.join(" OR ")})`];
}

function rangeCondition(column: Column, min: string, max: string): string[] {
	const conditions: string[] = [];
	if (column.kind === "number" || column.kind === "integer") {
		if (isNumber(min)) conditions.push(`${column.expression} >= ${min}`);
		if (isNumber(max)) conditions.push(`${column.expression} <= ${max}`);
	} else {
		// The upper bound includes the whole day.
		if (min)
			conditions.push(`${column.expression} >= ${dayStart(column, min)}`);
		if (max)
			conditions.push(`${column.expression} < ${dayStart(column, max, 1)}`);
	}
	return conditions;
}

/** Midnight UTC of a `YYYY-MM-DD` day, in the type of the given column. */
function dayStart(column: Column, day: string, offsetDays = 0): string {
	const date = `(${quoteText(day)}::DATE + ${offsetDays})`;
	if (column.kind === "timestamptz") return `to_timestamp(epoch(${date}))`;
	return column.kind === "timestamp" ? `${date}::TIMESTAMP` : date;
}

/** Conditions for everything that is selected. */
export function selectionConditions(
	columns: Column[],
	{ text, filters }: Selection,
): string[] {
	return [
		...filterConditions(columns, filters),
		...textConditions(columns, text),
	];
}

/** Every word must occur in at least one of the text columns, ignoring case. */
export function textConditions(columns: Column[], text: string): string[] {
	const textColumns = columns.filter((column) => column.kind === "text");
	return text
		.trim()
		.split(/\s+/)
		.filter(Boolean)
		.map((word) => {
			const needle = quoteText(word.toLowerCase());
			const matches = textColumns.map(
				(column) => `contains(lower(${column.expression}), ${needle})`,
			);
			return matches.length > 0 ? `(${matches.join(" OR ")})` : "false";
		});
}
