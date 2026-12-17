import { onScopeDispose, type ShallowRef, shallowRef } from "vue";
import type { Dataset } from "./dataset";
import { explainError } from "./errors";
import { exportRows } from "./export";
import type { Selection } from "./selection";
import { selectionConditions } from "./sql";

export type ExportState =
	| { kind: "idle" }
	| { kind: "running"; entries: number; loaded: number }
	| {
			kind: "done";
			entries: number;
			size: number;
			url: string;
			fileName: string;
	  }
	| { kind: "failed"; message: string };

export interface ExportControl {
	state: Readonly<ShallowRef<ExportState>>;
	start(selection: Selection, entries: number): Promise<void>;
	cancel(): void;
}

/** Exports selections of a dataset as new files, one at a time. */
export function useExport(dataset: Dataset): ExportControl {
	const state = shallowRef<ExportState>({ kind: "idle" });
	let abort = new AbortController();

	function reset() {
		abort.abort();
		if (state.value.kind === "done") URL.revokeObjectURL(state.value.url);
		state.value = { kind: "idle" };
	}

	async function start(selection: Selection, entries: number) {
		reset();
		abort = new AbortController();
		const { signal } = abort;
		let loaded = 0;
		state.value = { kind: "running", entries, loaded };
		try {
			const result = await exportRows(
				dataset.file,
				selectionConditions(dataset.columns, selection),
				(bytes) => {
					if (signal.aborted) return;
					loaded += bytes;
					state.value = { kind: "running", entries, loaded };
				},
				signal,
			);
			if (signal.aborted) return;
			const baseName = dataset.name.replace(/\.(geo)?parq(uet)?$/i, "");
			const fileName = `${baseName}-selection.parquet`;
			const url = URL.createObjectURL(result);
			state.value = { kind: "done", entries, size: result.size, url, fileName };
			save(url, fileName);
		} catch (cause) {
			if (signal.aborted) return;
			state.value = { kind: "failed", message: explainError(cause) };
		}
	}

	onScopeDispose(reset);

	return { state, start, cancel: reset };
}

function save(url: string, fileName: string) {
	const link = document.createElement("a");
	link.href = url;
	link.download = fileName;
	link.click();
}
