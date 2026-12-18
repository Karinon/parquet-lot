<script setup lang="ts">
import {
	CircleCheck,
	ClipboardCopy,
	FileDown,
	LoaderCircle,
	TriangleAlert,
	X,
} from "@lucide/vue";
import { computed } from "vue";
import type { Dataset } from "../dataset/dataset";
import type { FileListKind } from "../dataset/fileLists";
import type { Selection } from "../dataset/selection";
import { type FileListControl, MAX_LIST_ENTRIES } from "../dataset/useFileLists";
import { formatBytes, formatCount } from "../format";

const props = defineProps<{
	dataset: Dataset;
	selection: Selection;
	/** Number of selected entries. */
	total: number;
	/** Bytes of all their files, if known. */
	volume: number | null;
	control: FileListControl;
}>();

const { state } = props.control;

const LISTS = [
	{
		kind: "links",
		description: "Web addresses of all files, one per line, for example for wget -i.",
		action: "Save download links",
		icon: FileDown,
	},
	{
		kind: "paths",
		description: "Paths of all files on the file system, one per line.",
		action: "Copy local paths",
		icon: ClipboardCopy,
	},
] as const;

const lists = computed(() =>
	LISTS.filter(({ kind }) =>
		kind === "links"
			? props.dataset.linkColumns.length > 0
			: props.dataset.pathColumns.length > 0,
	),
);
const tooMany = computed(() => props.total >= MAX_LIST_ENTRIES);
const volume = computed(() =>
	props.volume === null ? "" : ` (${formatBytes(props.volume)})`,
);

function outcome(list: FileListKind): string | null {
	const current = state.value;
	if (current.kind !== "done" || current.list !== list) return null;
	const noun = list === "links" ? "link" : "path";
	if (current.items === 0) return `No ${noun}s found.`;
	const items = `${formatCount(current.items)} ${current.items === 1 ? noun : `${noun}s`}`;
	if (list === "links") return `Saved ${items}.`;
	return current.saved
		? `Saved ${items} as a file, because the browser did not allow copying.`
		: `Copied ${items}.`;
}
</script>

<template>
	<div v-if="lists.length > 0" class="grid gap-3 border-t border-line pt-3">
		<p v-if="tooMany" class="text-muted">
			Lists of files are available for fewer than
			{{ formatCount(MAX_LIST_ENTRIES) }} entries. Narrow down the selection
			first.
		</p>
		<template v-else>
			<div
				v-for="list in lists"
				:key="list.kind"
				class="flex flex-wrap items-center justify-between gap-3"
			>
				<div class="min-w-0 flex-1 basis-64">
					<p class="text-muted">
						{{ list.description }}
						Covers the files of {{ formatCount(total) }}
						{{ total === 1 ? "entry" : "entries" }}{{ volume }}.
					</p>
					<p
						v-if="state.kind === 'running' && state.list === list.kind"
						role="status"
						class="mt-1 flex items-center gap-1.5 text-muted tabular-nums"
					>
						<LoaderCircle class="size-4 shrink-0 animate-spin text-accent" />
						Collecting…
						<template v-if="dataset.loaded">
							{{ formatBytes(state.loaded) }} loaded.
						</template>
					</p>
					<p
						v-else-if="outcome(list.kind)"
						role="status"
						class="mt-1 flex items-center gap-1.5"
					>
						<CircleCheck class="size-4 shrink-0 text-accent" />{{
							outcome(list.kind)
						}}
					</p>
					<p
						v-else-if="state.kind === 'failed' && state.list === list.kind"
						role="alert"
						class="mt-1 flex items-start gap-1.5 text-danger"
					>
						<TriangleAlert class="mt-0.5 size-4 shrink-0" />
						<span class="min-w-0 break-words">{{ state.message }}</span>
					</p>
				</div>
				<button
					v-if="state.kind === 'running' && state.list === list.kind"
					type="button"
					class="button"
					@click="control.cancel()"
				>
					<X />Cancel
				</button>
				<button
					v-else
					type="button"
					class="button"
					:disabled="total === 0 || state.kind === 'running'"
					@click="control.start(list.kind, selection)"
				>
					<component :is="list.icon" />{{ list.action }}
				</button>
			</div>
		</template>
	</div>
</template>
