<script setup lang="ts">
import { FileDown, LoaderCircle, TriangleAlert, X } from "@lucide/vue";
import { computed } from "vue";
import type { Selection } from "../dataset/selection";
import {
	type DownloadLinksControl,
	MAX_LINK_ENTRIES,
} from "../dataset/useDownloadLinks";
import { formatBytes, formatCount } from "../format";

const props = defineProps<{
	selection: Selection;
	/** Number of selected entries. */
	total: number;
	/** Bytes of all their files, if known. */
	volume: number | null;
	/** Whether the file is read in pieces, so that collecting loads some. */
	remote: boolean;
	control: DownloadLinksControl;
}>();

const { state } = props.control;

const tooMany = computed(() => props.total >= MAX_LINK_ENTRIES);

const title = computed(() => {
	if (tooMany.value) {
		return `Available for fewer than ${formatCount(MAX_LINK_ENTRIES)} entries. Narrow down the selection to save their download links.`;
	}
	const entries = `${formatCount(props.total)} ${props.total === 1 ? "entry" : "entries"}`;
	const volume = props.volume === null ? "" : ` (${formatBytes(props.volume)})`;
	return `Save the web addresses of all files of the ${entries}${volume} as a text file, one per line, for example for wget -i`;
});
</script>

<template>
	<div class="flex flex-wrap items-center gap-2 text-sm">
		<template v-if="state.kind === 'running'">
			<span class="flex items-center gap-1.5 text-muted tabular-nums" role="status">
				<LoaderCircle class="size-4 animate-spin text-accent" />
				Collecting links…
				<template v-if="remote">{{ formatBytes(state.loaded) }} loaded</template>
			</span>
			<button type="button" class="button" @click="control.cancel()">
				<X />Cancel
			</button>
		</template>
		<template v-else>
			<span v-if="state.kind === 'done'" class="text-muted" role="status">
				{{
					state.links === 0
						? "No download links found"
						: `Saved ${formatCount(state.links)} ${state.links === 1 ? "link" : "links"}`
				}}
			</span>
			<span
				v-else-if="state.kind === 'failed'"
				role="alert"
				class="flex items-center gap-1.5 text-danger"
				:title="state.message"
			>
				<TriangleAlert class="size-4 shrink-0" />Links failed
			</span>
			<button
				type="button"
				class="button"
				:title="title"
				:disabled="total === 0 || tooMany"
				@click="control.start(selection)"
			>
				<FileDown />All download links
			</button>
		</template>
	</div>
</template>
