<script setup lang="ts">
import { CircleCheck, Download, LoaderCircle, TriangleAlert, X } from "@lucide/vue";
import { computed } from "vue";
import { useRoute } from "vue-router";
import type { Dataset } from "../dataset/dataset";
import { estimateExportSize, MAX_EXPORT_SIZE } from "../dataset/export";
import type { Selection } from "../dataset/selection";
import type { ExportControl } from "../dataset/useExport";
import type { FileListControl } from "../dataset/useFileLists";
import { formatBytes, formatCount } from "../format";
import FileListsSection from "./FileListsSection.vue";

const props = defineProps<{
	dataset: Dataset;
	selection: Selection;
	/** Number of selected entries. */
	total: number;
	/** Whether the selection is still being applied. */
	loading: boolean;
	control: ExportControl;
	/** Bytes of all files of the selected entries, if known. */
	volume: number | null;
	lists: FileListControl;
}>();

const { query } = useRoute();
const originalUrl = typeof query.url === "string" ? query.url : null;

const { state } = props.control;
const size = computed(() => estimateExportSize(props.dataset, props.total));
const isWholeFile = computed(() => props.total === props.dataset.rowCount);

function describeEntries(count: number): string {
	return `${formatCount(count)} ${count === 1 ? "entry" : "entries"}`;
}
</script>

<template>
	<section
		class="grid gap-3 rounded-xl border border-line bg-surface px-5 py-4 text-sm"
		aria-label="Export"
	>
		<template v-if="state.kind === 'running'">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<p class="flex min-w-0 flex-1 basis-64 items-center gap-2.5 text-muted">
					<LoaderCircle class="size-5 shrink-0 animate-spin text-accent" />
					<span class="tabular-nums">
						Exporting {{ describeEntries(state.entries) }}…
						<template v-if="dataset.loaded">
							{{ formatBytes(state.loaded) }} of at most
							{{ formatBytes(dataset.size) }} loaded.
						</template>
						You can keep searching.
					</span>
				</p>
				<button type="button" class="button" @click="control.cancel()">
					<X />Cancel
				</button>
			</div>
		</template>
		<template v-else>
			<div
				v-if="isWholeFile"
				class="flex flex-wrap items-center justify-between gap-3"
			>
				<p class="text-muted">
					All entries are selected. Filter or search first to export a part of
					the file.
				</p>
				<a v-if="originalUrl" :href="originalUrl" download class="button">
					<Download />Original file ({{ formatBytes(dataset.size) }})
				</a>
			</div>
			<p v-else-if="total === 0" class="text-muted">
				There are no entries to export.
			</p>
			<p v-else-if="size > MAX_EXPORT_SIZE" class="text-muted">
				{{ describeEntries(total) }} make a file of about
				{{ formatBytes(size) }}. Your browser can create files of up to
				{{ formatBytes(MAX_EXPORT_SIZE) }}, so narrow down the selection first.
			</p>
			<div v-else class="flex flex-wrap items-center justify-between gap-3">
				<p class="min-w-0 flex-1 basis-64 text-muted">
					{{ describeEntries(total) }} with all columns, about
					{{ formatBytes(size) }}.
					<template v-if="dataset.loaded">
						This may load up to {{ formatBytes(dataset.size) }}, depending on how
						scattered the entries are in the file.
					</template>
				</p>
				<button
					type="button"
					class="button-primary"
					:disabled="loading"
					@click="control.start(selection, total)"
				>
					<Download />Export as Parquet
				</button>
			</div>
			<p
				v-if="state.kind === 'done'"
				role="status"
				class="flex items-start gap-2 border-t border-line pt-3"
			>
				<CircleCheck class="mt-0.5 size-4 shrink-0 text-accent" />
				<span class="min-w-0 break-words">
					Exported {{ describeEntries(state.entries) }} ({{
						formatBytes(state.size)
					}}) to
					<a
						:href="state.url"
						:download="state.fileName"
						title="Save again"
						class="font-medium break-all text-accent underline"
						>{{ state.fileName }}</a
					>
				</span>
			</p>
			<p
				v-if="state.kind === 'failed'"
				role="alert"
				class="flex items-start gap-2 text-danger"
			>
				<TriangleAlert class="mt-0.5 size-4 shrink-0" />
				<span class="min-w-0 break-words">{{ state.message }}</span>
			</p>
		</template>
		<FileListsSection
			:dataset="dataset"
			:selection="selection"
			:total="total"
			:volume="volume"
			:control="lists"
		/>
	</section>
</template>
