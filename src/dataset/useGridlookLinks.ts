import { onScopeDispose, shallowReactive } from "vue";
import { type DataLink, findDataLinks } from "../gridlook";
import type { Dataset } from "./dataset";

/** Entries this close to the visible part of the page are loaded as well. */
const MARGIN = "300px";

export interface GridlookLinks {
	/** Links of an entry, "failed", or `undefined` while they are not loaded. */
	get(rowNumber: number): DataLink[] | "failed" | undefined;
	/** Loads the links of an entry once its element is visible. */
	observe(element: Element, rowNumber: number): void;
	unobserve(element: Element): void;
}

/**
 * Finds the Gridlook links of entries. They tend to be in the largest column of
 * a file, so only the entries on screen are loaded, several at a time.
 */
export function useGridlookLinks(dataset: Dataset): GridlookLinks {
	const links = shallowReactive(new Map<number, DataLink[] | "failed">());
	const rowNumbers = new Map<Element, number>();
	const wanted = new Set<number>();
	let running = false;

	const observer = new IntersectionObserver(
		(changes) => {
			for (const { target, isIntersecting } of changes) {
				const rowNumber = rowNumbers.get(target);
				if (rowNumber === undefined) continue;
				if (!isIntersecting) wanted.delete(rowNumber);
				else if (!Array.isArray(links.get(rowNumber))) wanted.add(rowNumber);
			}
			void load();
		},
		{ rootMargin: MARGIN },
	);

	async function load() {
		if (running) return;
		running = true;
		while (wanted.size > 0) {
			const batch = [...wanted];
			wanted.clear();
			try {
				const values = await dataset.readLinkColumns(batch);
				for (const rowNumber of batch) {
					links.set(rowNumber, findDataLinks(values.get(rowNumber) ?? null));
				}
			} catch {
				for (const rowNumber of batch) links.set(rowNumber, "failed");
			}
		}
		running = false;
	}

	onScopeDispose(() => {
		wanted.clear();
		observer.disconnect();
	});

	return {
		get: (rowNumber) => links.get(rowNumber),
		observe(element, rowNumber) {
			if (dataset.linkColumns.length === 0) return;
			rowNumbers.set(element, rowNumber);
			observer.observe(element);
		},
		unobserve(element) {
			const rowNumber = rowNumbers.get(element);
			if (rowNumber !== undefined) wanted.delete(rowNumber);
			rowNumbers.delete(element);
			observer.unobserve(element);
		},
	};
}
