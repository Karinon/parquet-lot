import type { LocationQuery, LocationQueryRaw } from "vue-router";
import type { Column } from "./columns";
import { type Filter, type Filters, isEmptyFilter } from "./filters";
import type { Value } from "./values";

/** Everything people can choose about the results; stored in the URL. */
export interface Selection {
	text: string;
	filters: Filters;
	sorting: Sorting;
	page: number;
	/** Whether to highlight what differs from the entry before. */
	showChanges: boolean;
}

export interface Sorting {
	/** Column id, or an empty string for the order in the file. */
	column: string;
	descending: boolean;
}

/** Keeps column names apart from the other query parameters. */
const FILTER_PREFIX = "f.";
const RANGE_SEPARATOR = "..";

/** Reads a selection from the URL, ignoring whatever does not fit the file. */
export function parseSelection(
	query: LocationQuery,
	columns: Column[],
): Selection {
	const filters: Filters = {};
	for (const column of columns) {
		const raw = query[FILTER_PREFIX + column.id];
		if (raw === undefined) continue;
		const filter = parseFilter(column, Array.isArray(raw) ? raw : [raw]);
		if (!isEmptyFilter(filter)) filters[column.id] = filter;
	}
	return {
		text: first(query.q).trim(),
		filters,
		sorting: parseSorting(first(query.sort), columns),
		page: Math.max(1, Number.parseInt(first(query.page), 10) || 1),
		showChanges: query.changes !== undefined,
	};
}

export function selectionToQuery(selection: Selection): LocationQueryRaw {
	const { text, filters, sorting, page, showChanges } = selection;
	const query: LocationQueryRaw = {};
	if (text) query.q = text;
	for (const [id, filter] of Object.entries(filters)) {
		if (isEmptyFilter(filter)) continue;
		// `null` (no value) becomes a parameter without "=", unlike empty text.
		query[FILTER_PREFIX + id] =
			filter.kind === "values"
				? filter.selected
				: `${filter.min}${RANGE_SEPARATOR}${filter.max}`;
	}
	if (sorting.column) {
		query.sort = (sorting.descending ? "-" : "") + sorting.column;
	}
	if (page > 1) query.page = String(page);
	if (showChanges) query.changes = null;
	return query;
}

function first(raw: LocationQuery[string] | undefined): string {
	return (Array.isArray(raw) ? raw[0] : raw) ?? "";
}

function parseFilter(column: Column, raw: (string | null)[]): Filter {
	if (!column.range) return { kind: "values", selected: [...new Set(raw)] };
	const [min = "", max = ""] = (raw[0] ?? "").split(RANGE_SEPARATOR);
	const valid = ["integer", "number"].includes(column.kind) ? isNumber : isDay;
	return {
		kind: "range",
		min: valid(min) ? min : "",
		max: valid(max) ? max : "",
	};
}

function parseSorting(raw: string, columns: Column[]): Sorting {
	const sortable = (id: string) =>
		columns.some((column) => column.id === id && column.kind !== "list");
	if (sortable(raw)) return { column: raw, descending: false };
	const column = raw.replace(/^-/, "");
	return sortable(column)
		? { column, descending: true }
		: { column: "", descending: false };
}

/** Also makes sure that the text can be used in SQL as it is. */
export function isNumber(text: string): boolean {
	return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(text);
}

function isDay(text: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));
}

/**
 * The filter that results from clicking a value of a column: choices are added
 * or, if already selected, removed. Ranges shrink to the value, or for times to
 * its day. Returns `null` if the value cannot be filtered by.
 */
export function toggleValue(
	column: Column,
	filter: Filter | undefined,
	value: Value,
): Filter | null {
	if (!column.range) {
		if (value !== null && typeof value !== "string") return null;
		const selected = filter?.kind === "values" ? filter.selected : [];
		return {
			kind: "values",
			selected: selected.includes(value)
				? selected.filter((item) => item !== value)
				: [...selected, value],
		};
	}
	if (isSelected(column, filter, value)) {
		return { kind: "range", min: "", max: "" };
	}
	const bound = rangeBound(column, value);
	return bound === null ? null : { kind: "range", min: bound, max: bound };
}

export function isSelected(
	column: Column,
	filter: Filter | undefined,
	value: Value,
): boolean {
	if (!filter) return false;
	if (filter.kind === "values") {
		return filter.selected.some((item) => item === value);
	}
	const bound = rangeBound(column, value);
	return bound !== null && filter.min === bound && filter.max === bound;
}

function rangeBound(column: Column, value: Value): string | null {
	const text = String(value);
	if (column.kind === "integer" || column.kind === "number") {
		return isNumber(text) ? text : null;
	}
	const day = text.split(" ")[0] ?? "";
	return isDay(day) ? day : null;
}
