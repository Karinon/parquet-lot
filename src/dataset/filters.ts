export interface ValuesFilter {
	kind: "values";
	/** `null` stands for rows without a value. */
	selected: (string | null)[];
}

export interface RangeFilter {
	kind: "range";
	/** A number or a `YYYY-MM-DD` day; empty means unbounded. */
	min: string;
	max: string;
}

export type Filter = ValuesFilter | RangeFilter;

/** Active filters by column id. */
export type Filters = Record<string, Filter>;

export function isEmptyFilter(filter: Filter): boolean {
	return filter.kind === "values"
		? filter.selected.length === 0
		: filter.min === "" && filter.max === "";
}
