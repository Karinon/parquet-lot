import {
	computed,
	onScopeDispose,
	type Ref,
	reactive,
	ref,
	shallowRef,
	watch,
} from "vue";
import type { Column } from "./columns";
import type { Dataset } from "./dataset";
import { explainError, isCancellation } from "./errors";
import type { Selection } from "./selection";
import {
	filterConditions,
	quoteIdentifier,
	quoteText,
	textConditions,
	whereClause,
} from "./sql";
import { formatValue, toValue, type Value } from "./values";

export const PAGE_SIZE = 25;
const INITIALLY_OPEN_FACETS = 8;
const INITIAL_FACET_VALUES = 8;
const MORE_FACET_VALUES = 50;
const MAX_ENTRY_FIELDS = 12;
/** Facets of a remote file start closed once they would load more than this. */
const MAX_INITIAL_DOWNLOAD = 5_000_000;

export interface FacetValue {
	value: string | null;
	count: number;
}

export interface Facet {
	column: Column;
	open: boolean;
	loading: boolean;
	/** Whether results were shown before, so the column is already here. */
	loaded: boolean;
	/** Choices of a values facet, most frequent first. */
	values: FacetValue[];
	/** Number of distinct values matching the facet's own search. */
	valueCount: number;
	/** Number of entries the values were counted in. */
	entryCount: number;
	limit: number;
	search: string;
	/** Smallest and largest value of a range facet. */
	extent: { min: string; max: string } | null;
}

export interface Entry {
	rowNumber: number;
	title: Value;
	/** Bytes of all files of the entry, if the file has a size column. */
	size: number | null;
	/** Persistent identifier, if the file has a PID column. */
	pid: string | null;
	/** Including empty ones. Choices come as text, exactly as in their facet. */
	fields: { column: Column; value: Value }[];
}

/**
 * Keeps the results of a faceted search up to date with the selection.
 *
 * DuckDB answers one query at a time. Every change therefore marks the affected
 * parts as outdated, and a single loop refreshes them in order of importance.
 * A part that becomes outdated again while its query runs is cancelled and
 * redone.
 */
export function useFacetedSearch(
	dataset: Dataset,
	selection: Readonly<Ref<Selection>>,
) {
	const { columns } = dataset;
	const sortColumns = columns.filter((column) => column.kind !== "list");
	const { titleColumn, sizeColumn, pidColumn } = dataset;
	// Size and PID are shown as badges instead.
	const entryColumns = columns
		.filter(
			(column) =>
				![titleColumn, sizeColumn, pidColumn].includes(column) &&
				dataset.facets.includes(column),
		)
		.slice(0, MAX_ENTRY_FIELDS);

	const total = ref(dataset.rowCount);
	/** Sum of the size column over the selected entries, if there is one. */
	const volume = ref<number | null>(null);
	const entries = shallowRef<Entry[]>([]);
	/** The last entry of the page before. */
	const entryBefore = shallowRef<Entry>();
	const entriesLoading = ref(true);
	const error = ref<string | null>(null);
	let initialDownload = 0;
	const facets = reactive<Facet[]>(
		dataset.facets.map((column, index) => ({
			column,
			open:
				column.id in selection.value.filters ||
				(index < INITIALLY_OPEN_FACETS && isAffordable(column)),
			loading: true,
			loaded: false,
			values: [],
			valueCount: 0,
			entryCount: 0,
			limit: INITIAL_FACET_VALUES,
			search: "",
			extent: null,
		})),
	);
	const pageCount = computed(() =>
		Math.max(1, Math.ceil(total.value / PAGE_SIZE)),
	);

	function isAffordable(column: Column): boolean {
		if (!dataset.loaded) return true;
		if (initialDownload + column.bytes > MAX_INITIAL_DOWNLOAD) return false;
		initialDownload += column.bytes;
		return true;
	}

	let textMatches = false;
	const matchesTable = "text_matches";
	const currentSource = () => (textMatches ? matchesTable : dataset.source);

	type Part = "text" | "total" | "entries" | Facet;
	const outdated = new Set<Part>();
	let running: Part | undefined;
	let disposed = false;

	function refresh(...parts: Part[]) {
		for (const part of parts) {
			outdated.add(part);
			if (part === "entries") entriesLoading.value = true;
			else if (typeof part === "object") part.loading = true;
			if (part === running) dataset.cancelQuery();
		}
		void run();
	}

	function refreshResults() {
		refresh("total", "entries", ...facets);
	}

	function nextPart(): Part | undefined {
		for (const part of ["text", "total", "entries"] as const) {
			if (outdated.has(part)) return part;
		}
		// Closed facets stay outdated until they are opened.
		return facets.find((facet) => facet.open && outdated.has(facet));
	}

	async function run() {
		if (running) return;
		let part = nextPart();
		try {
			for (; part && !disposed; part = nextPart()) {
				running = part;
				outdated.delete(part);
				try {
					const apply = await load(part);
					if (!outdated.has(part)) apply();
				} catch (cause) {
					// Cancelled queries are not errors, just to be done again.
					if (isCancellation(cause)) outdated.add(part);
					else if (!outdated.has(part) && !disposed) throw cause;
				}
			}
			error.value = null;
		} catch (cause) {
			// Leave the rest outdated, so that the next change tries again.
			if (part) outdated.add(part);
			entriesLoading.value = false;
			for (const facet of facets) facet.loading = false;
			error.value = explainError(cause);
		} finally {
			running = undefined;
		}
	}

	/** Queries one part and returns a function that puts the result in place. */
	function load(part: Part): Promise<() => void> {
		if (part === "text") return loadTextMatches();
		if (part === "total") return loadTotal();
		if (part === "entries") return loadEntries();
		return part.column.range ? loadExtent(part) : loadValues(part);
	}

	/**
	 * Searching text is far slower than filtering, so its matches are stored in
	 * a temporary table that all further queries use instead of the file.
	 */
	async function loadTextMatches() {
		const conditions = textConditions(columns, selection.value.text);
		if (conditions.length > 0) {
			const roots = new Set(columns.map((column) => column.path[0] ?? ""));
			const names = [...roots].map(quoteIdentifier);
			await dataset.query(
				`CREATE OR REPLACE TEMP TABLE ${matchesTable} AS SELECT ${["file_row_number", ...names].join(", ")} FROM ${dataset.source} ${whereClause(conditions)}`,
			);
		} else {
			await dataset.query(`DROP TABLE IF EXISTS ${matchesTable}`);
		}
		textMatches = conditions.length > 0;
		return () => {};
	}

	async function loadTotal() {
		const where = whereClause(
			filterConditions(columns, selection.value.filters),
		);
		const sum = sizeColumn ? `sum(${sizeColumn.expression})::DOUBLE` : "NULL";
		const table = await dataset.query(
			`SELECT count(*) AS total, ${sum} AS volume FROM ${currentSource()} ${where}`,
		);
		const row = table.get(0);
		return () => {
			total.value = Number(row?.total ?? 0);
			volume.value =
				row?.volume === null || row?.volume === undefined
					? null
					: Number(row.volume);
		};
	}

	async function loadEntries() {
		const where = whereClause(
			filterConditions(columns, selection.value.filters),
		);
		const { sorting, page } = selection.value;
		const before = page > 1 ? 1 : 0;
		const sortColumn = sortColumns.find(({ id }) => id === sorting.column);
		const order = sortColumn
			? `ORDER BY ${sortColumn.expression} ${sorting.descending ? "DESC" : "ASC"} NULLS LAST, file_row_number`
			: "";
		const fields = entryColumns.map(
			({ expression, range, kind }, index) =>
				`${expression}${range ? "" : kind === "list" ? "::VARCHAR[]" : "::VARCHAR"} AS field_${index}`,
		);
		const title = titleColumn?.expression ?? "NULL";
		const size = sizeColumn ? `${sizeColumn.expression}::DOUBLE` : "NULL";
		const pid = pidColumn ? `${pidColumn.expression}::VARCHAR` : "NULL";
		const table = await dataset.query(
			`SELECT ${["file_row_number AS entry_row", `${title} AS entry_title`, `${size} AS entry_size`, `${pid} AS entry_pid`, ...fields].join(", ")}
			FROM ${currentSource()} ${where} ${order}
			LIMIT ${PAGE_SIZE + before} OFFSET ${(page - 1) * PAGE_SIZE - before}`,
		);
		const types = new Map(
			table.schema.fields.map((field) => [field.name, field.type]),
		);
		const loaded = table.toArray().map((row): Entry => {
			const read = (name: string): Value => {
				const type = types.get(name);
				return type ? toValue(row[name], type) : null;
			};
			return {
				rowNumber: Number(row.entry_row),
				title: read("entry_title"),
				size: row.entry_size === null ? null : Number(row.entry_size),
				pid: row.entry_pid === null ? null : String(row.entry_pid),
				fields: entryColumns.map((column, index) => ({
					column,
					value: read(`field_${index}`),
				})),
			};
		});
		return () => {
			entryBefore.value = before ? loaded[0] : undefined;
			entries.value = loaded.slice(before);
			entriesLoading.value = false;
		};
	}

	async function loadValues(facet: Facet) {
		const { id, expression, kind } = facet.column;
		const filter = selection.value.filters[id];
		const selected = filter?.kind === "values" ? filter.selected : [];
		const value =
			kind === "list"
				? `unnest(${expression}::VARCHAR[])`
				: `${expression}::VARCHAR`;
		const where = whereClause(
			filterConditions(columns, selection.value.filters, id),
		);
		const search = facet.search.trim().toLowerCase();
		const searchWhere = search
			? `WHERE contains(lower(value), ${quoteText(search)})`
			: "";
		const selectedFirst = selected.map((item) =>
			item === null ? "value IS NULL" : `value = ${quoteText(item)}`,
		);
		const order = [
			...(selectedFirst.length > 0
				? [`coalesce(${selectedFirst.join(" OR ")}, false) DESC`]
				: []),
			"count DESC",
			"value",
		];
		const table = await dataset.query(
			`SELECT value, count(*) AS count, count(*) OVER () AS value_count,
				(SELECT count(*) FROM ${currentSource()} ${where}) AS entry_count
			FROM (SELECT ${value} AS value FROM ${currentSource()} ${where}) ${searchWhere}
			GROUP BY value ORDER BY ${order.join(", ")}
			LIMIT ${Math.max(facet.limit, selected.length)}`,
		);
		const rows = table.toArray();
		const values = rows.map(
			(row): FacetValue => ({ value: row.value, count: Number(row.count) }),
		);
		// Keep selected values visible even when nothing matches them any more.
		if (!search) {
			const listed = new Set(values.map((item) => item.value));
			const missing = selected.filter((item) => !listed.has(item));
			values.unshift(...missing.map((value) => ({ value, count: 0 })));
		}
		return () => {
			facet.values = values;
			facet.valueCount = Number(rows[0]?.value_count ?? 0);
			facet.entryCount = Number(rows[0]?.entry_count ?? 0);
			facet.loading = false;
			facet.loaded = true;
		};
	}

	async function loadExtent(facet: Facet) {
		const { id, expression } = facet.column;
		const where = whereClause(
			filterConditions(columns, selection.value.filters, id),
		);
		const table = await dataset.query(
			`SELECT min(${expression}) AS min, max(${expression}) AS max FROM ${currentSource()} ${where}`,
		);
		const row = table.get(0);
		const type = table.schema.fields[0]?.type;
		const format = (raw: unknown) =>
			type ? formatValue(toValue(raw, type)) : "";
		return () => {
			const min = format(row?.min);
			facet.extent = min ? { min, max: format(row?.max) } : null;
			facet.loading = false;
			facet.loaded = true;
		};
	}

	function toggleFacet(facet: Facet) {
		facet.open = !facet.open;
		// Closing a facet also stops loading it.
		if (running === facet) refresh(facet);
		else void run();
	}

	function searchFacet(facet: Facet, search: string) {
		facet.search = search;
		refresh(facet);
	}

	function showMoreValues(facet: Facet) {
		facet.limit += MORE_FACET_VALUES;
		refresh(facet);
	}

	onScopeDispose(() => {
		disposed = true;
	});

	watch(selection, (now, before) => {
		const textChanged = now.text !== before.text;
		if (textChanged) refresh("text");
		if (textChanged || !isSame(now.filters, before.filters)) refreshResults();
		else if (now.page !== before.page || !isSame(now.sorting, before.sorting)) {
			refresh("entries");
		}
	});

	if (selection.value.text) refresh("text");
	refreshResults();

	return {
		sortColumns,
		pageCount,
		total,
		volume,
		entries,
		entryBefore,
		entriesLoading,
		error,
		facets,
		toggleFacet,
		searchFacet,
		showMoreValues,
	};
}

function isSame(a: unknown, b: unknown): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}
