import { onScopeDispose, type ShallowRef, shallowRef } from "vue";
import type { Dataset } from "./dataset";
import { collectDownloadLinks } from "./downloadLinks";
import { explainError } from "./errors";
import type { Selection } from "./selection";
import { selectionConditions } from "./sql";

/**
 * Collecting links reads their columns, often the largest of a file, so it is
 * only offered for selections with fewer entries than this.
 */
export const MAX_LINK_ENTRIES = 10_000;

export type DownloadLinksState =
	| { kind: "idle" }
	| { kind: "running"; loaded: number }
	| { kind: "done"; links: number }
	| { kind: "failed"; message: string };

export interface DownloadLinksControl {
	state: Readonly<ShallowRef<DownloadLinksState>>;
	/** Collects the links of all selected entries and saves them as a file. */
	start(selection: Selection): Promise<void>;
	cancel(): void;
}

export function useDownloadLinks(dataset: Dataset): DownloadLinksControl {
	const state = shallowRef<DownloadLinksState>({ kind: "idle" });
	const baseName = dataset.name.replace(/\.(geo)?parq(uet)?$/i, "");
	let abort = new AbortController();

	function cancel() {
		abort.abort();
		state.value = { kind: "idle" };
	}

	async function start(selection: Selection) {
		cancel();
		abort = new AbortController();
		const { signal } = abort;
		let loaded = 0;
		state.value = { kind: "running", loaded };
		try {
			const links = await collectDownloadLinks(
				dataset.file,
				dataset.linkColumns,
				selectionConditions(dataset.columns, selection),
				(bytes) => {
					if (signal.aborted) return;
					loaded += bytes;
					state.value = { kind: "running", loaded };
				},
				signal,
			);
			if (signal.aborted) return;
			if (links.length > 0) save(links, `${baseName}-links.txt`);
			state.value = { kind: "done", links: links.length };
		} catch (cause) {
			if (signal.aborted) return;
			state.value = { kind: "failed", message: explainError(cause) };
		}
	}

	onScopeDispose(() => abort.abort());
	return { state, start, cancel };
}

/** Saves the links one per line, which download tools take as input. */
function save(links: string[], fileName: string) {
	const text = `${links.join("\n")}\n`;
	const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = fileName;
	link.click();
	URL.revokeObjectURL(url);
}
