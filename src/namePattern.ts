/** Names are only cut next to these, so that no word or number is torn apart. */
const SEPARATORS = "_-./";

export interface NamePattern {
	/** What all names share, with `*` for the rest, such as `tas_Amon_*.nc`. */
	pattern: string;
	/** What is different about each name, in the same order. */
	differences: string[];
}

/** Separates what several names share from what tells them apart. */
export function findNamePattern(names: string[]): NamePattern | null {
	const [first = ""] = names;
	if (names.length < 2) return null;
	const shortest = Math.min(...names.map((name) => name.length));
	const isShared = (index: number) =>
		names.every((name) => name.at(index) === first.at(index));
	const isSeparator = (index: number) =>
		SEPARATORS.includes(first.at(index) ?? "");

	let start = 0;
	while (start < shortest && isShared(start)) start++;
	while (start > 0 && !isSeparator(start - 1)) start--;
	let end = 0;
	while (end < shortest - start && isShared(-end - 1)) end++;
	while (end > 0 && !isSeparator(-end)) end--;
	if (start + end === 0) return null;

	return {
		pattern: `${first.slice(0, start)}*${first.slice(first.length - end)}`,
		differences: names.map(
			(name) => name.slice(start, name.length - end) || name,
		),
	};
}
