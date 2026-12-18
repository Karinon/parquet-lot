import { onScopeDispose, type ShallowRef, shallowRef } from "vue";
import type { Dataset } from "./dataset";
import { explainError } from "./errors";
import { collectFileList, type FileListKind } from "./fileLists";
import type { Selection } from "./selection";
import { selectionConditions } from "./sql";

/**
 * Collecting lists reads their columns, often the largest of a file, so it is
 * only offered for selections with fewer entries than this.
 */
export const MAX_LIST_ENTRIES = 10_000;

export type FileListState =
	| { kind: "idle" }
	| { kind: "running"; list: FileListKind; loaded: number }
	| {
			kind: "done";
			list: FileListKind;
			items: number;
			/** Whether the list was saved as a file because copying failed. */
			saved: boolean;
	  }
	| { kind: "failed"; list: FileListKind; message: string };

export interface FileListControl {
	state: Readonly<ShallowRef<FileListState>>;
	/**
	 * Collects the list for all selected entries. Links are saved as a file,
	 * paths are copied.
	 */
	start(list: FileListKind, selection: Selection): Promise<void>;
	cancel(): void;
}

export function useFileLists(dataset: Dataset): FileListControl {
	const state = shallowRef<FileListState>({ kind: "idle" });
	const baseName = dataset.name.replace(/\.(geo)?parq(uet)?$/i, "");
	let abort = new AbortController();

	function cancel() {
		abort.abort();
		state.value = { kind: "idle" };
	}

	async function start(list: FileListKind, selection: Selection) {
		cancel();
		abort = new AbortController();
		const { signal } = abort;
		let loaded = 0;
		state.value = { kind: "running", list, loaded };
		try {
			const items = await collectFileList(
				list,
				dataset.file,
				list === "links" ? dataset.linkColumns : dataset.pathColumns,
				selectionConditions(dataset.columns, selection),
				(bytes) => {
					if (signal.aborted) return;
					loaded += bytes;
					state.value = { kind: "running", list, loaded };
				},
				signal,
			);
			if (signal.aborted) return;
			let saved = false;
			if (items.length > 0) {
				const text = `${items.join("\n")}\n`;
				if (list === "links" || !(await copy(text))) {
					save(text, `${baseName}-${list}.txt`);
					saved = true;
				}
			}
			state.value = { kind: "done", list, items: items.length, saved };
		} catch (cause) {
			if (signal.aborted) return;
			state.value = { kind: "failed", list, message: explainError(cause) };
		}
	}

	onScopeDispose(() => abort.abort());
	return { state, start, cancel };
}

/**
 * Some browsers only allow copying right after a click, which may be long ago
 * once the list is ready.
 */
async function copy(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}

function save(text: string, fileName: string) {
	const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = fileName;
	link.click();
	URL.revokeObjectURL(url);
}
