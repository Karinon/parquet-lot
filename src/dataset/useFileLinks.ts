import { onScopeDispose, shallowReactive } from "vue";
import { type DataLink, findDataLinks } from "../gridlook";
import { findDownloadLinks } from "../links";
import type { Dataset } from "./dataset";

/** Entries this close to the visible part of the page are loaded as well. */
const MARGIN = "300px";

export interface EntryFiles {
	/** Files that Gridlook can open. */
	gridlook: DataLink[];
	/** Web addresses of all files, to download them. */
	downloads: string[];
}

export interface FileLinks {
	/** Files of an entry, "failed", or `undefined` while they are not loaded. */
	get(rowNumber: number): EntryFiles | "failed" | undefined;
	/** Loads the links of an entry once its element is visible. */
	observe(element: Element, rowNumber: number): void;
	unobserve(element: Element): void;
}

/**
 * Finds the links to the files of entries. They tend to be in the largest
 * column of a file, so only the entries on screen are loaded, several at a time.
 */
export function useFileLinks(dataset: Dataset): FileLinks {
	const links = shallowReactive(new Map<number, EntryFiles | "failed">());
	const rowNumbers = new Map<Element, number>();
	const wanted = new Set<number>();
	let running = false;

	const observer = new IntersectionObserver(
		(changes) => {
			for (const { target, isIntersecting } of changes) {
				const rowNumber = rowNumbers.get(target);
				if (rowNumber === undefined) continue;
				if (!isIntersecting) wanted.delete(rowNumber);
				else if (typeof links.get(rowNumber) !== "object")
					wanted.add(rowNumber);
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
					const row = values.get(rowNumber) ?? {};
					links.set(rowNumber, {
						gridlook: findDataLinks(row),
						downloads: findDownloadLinks(row),
					});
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
