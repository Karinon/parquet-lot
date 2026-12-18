import { DataType, type Field, type Schema } from "apache-arrow";
import { columnExpression } from "./sql";

export type ColumnKind =
	| "text"
	| "boolean"
	| "integer"
	| "number"
	| "date"
	| "timestamp"
	| "timestamptz"
	| "list";

/** A column, or a field inside a struct column, holding simple values. */
export interface Column {
	/** The path joined with dots; also used as the label. */
	id: string;
	path: string[];
	kind: ColumnKind;
	expression: string;
	/** Compressed size in the file, which is what reading the column costs. */
	bytes: number;
	/** Whether the values differ between rows. */
	varies: boolean;
	/** Filtered by a range instead of by choosing values. */
	range: boolean;
	/** Most values are unique, so they identify rows and make a poor facet. */
	identifier: boolean;
}

export type SchemaColumn = Pick<Column, "id" | "path" | "kind" | "expression">;

/** Lists all simple columns of a file, including those nested in structs. */
export function findColumns(
	schema: Schema,
	ignored: Set<string>,
): SchemaColumn[] {
	const visit = (fields: Field[], parents: string[]): SchemaColumn[] =>
		fields.flatMap((field) => {
			const path = [...parents, field.name];
			const id = path.join(".");
			if (ignored.has(id)) return [];
			if (DataType.isStruct(field.type)) {
				return visit(field.type.children, path);
			}
			const kind = columnKind(field.type);
			return kind
				? [{ id, path, kind, expression: columnExpression(path) }]
				: [];
		});
	return visit(schema.fields, []);
}

/** Whether a column contains text, possibly deep inside a nested value. */
export function containsText({ type }: Field): boolean {
	return (
		columnKind(type) === "text" || (type.children ?? []).some(containsText)
	);
}

function columnKind(type: DataType): ColumnKind | null {
	if (DataType.isDictionary(type)) return columnKind(type.dictionary);
	if (DataType.isUtf8(type) || DataType.isLargeUtf8(type)) return "text";
	if (DataType.isBool(type)) return "boolean";
	if (DataType.isInt(type)) return "integer";
	if (DataType.isFloat(type) || DataType.isDecimal(type)) return "number";
	if (DataType.isDate(type)) return "date";
	if (DataType.isTimestamp(type)) {
		return type.timezone ? "timestamptz" : "timestamp";
	}
	if (DataType.isList(type)) {
		const item = type.children[0] && columnKind(type.children[0].type);
		return item && item !== "list" ? "list" : null;
	}
	return null;
}

const TITLE_NAMES = ["title", "name", "names.primary", "id"];

/** Picks the column that best serves as the headline of an entry. */
export function findTitleColumn(columns: Column[]): Column | undefined {
	const text = columns.filter((column) => column.kind === "text");
	for (const name of TITLE_NAMES) {
		const match = text.find((column) => column.id.toLowerCase() === name);
		if (match) return match;
	}
	return text.find((column) => column.identifier) ?? text[0];
}

/** A top-level column `size` with numbers, as written by STAC tools. */
export function findSizeColumn(columns: Column[]): Column | undefined {
	return columns.find(
		({ path, kind }) =>
			path.length === 1 &&
			path[0]?.toLowerCase() === "size" &&
			(kind === "integer" || kind === "number"),
	);
}

/** A top-level text column `pid` with persistent identifiers. */
export function findPidColumn(columns: Column[]): Column | undefined {
	return columns.find(
		({ path, kind }) =>
			path.length === 1 && path[0]?.toLowerCase() === "pid" && kind === "text",
	);
}
