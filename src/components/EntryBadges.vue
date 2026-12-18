<script setup lang="ts">
import { ExternalLink, FileDown, Fingerprint, HardDrive } from "@lucide/vue";
import { computed } from "vue";
import type { Entry } from "../dataset/useFacetedSearch";
import type { FileLinks } from "../dataset/useFileLinks";
import { formatBytes, formatCount } from "../format";
import { pidLink } from "../links";

const props = defineProps<{
	entry: Entry;
	links: FileLinks;
	/** Name of the entry, used for the file of download links. */
	name: string;
}>();

const size = computed(() =>
	props.entry.size === null ? null : formatBytes(props.entry.size),
);
const pid = computed(() => (props.entry.pid ? pidLink(props.entry.pid) : null));
const downloads = computed(() => {
	const found = props.links.get(props.entry.rowNumber);
	return typeof found === "object" ? found.downloads : [];
});
const downloadsTitle = computed(
	() =>
		`Save the web addresses of ${downloads.value.length === 1 ? "the file" : `all ${formatCount(downloads.value.length)} files`}, one per line, for example for wget -i`,
);

/** Saves the links as a text file, which download tools take as input. */
function saveDownloads() {
	const text = `${downloads.value.join("\n")}\n`;
	const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = `${props.name.replace(/[^\w.-]+/g, "_") || "entry"}-links.txt`;
	link.click();
	URL.revokeObjectURL(url);
}
</script>

<template>
	<ul
		v-if="size || pid || downloads.length > 0"
		class="mt-2 flex flex-wrap gap-1.5 text-xs leading-5"
	>
		<li
			v-if="size"
			class="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 font-medium tabular-nums"
			:title="`All files of this entry: ${formatCount(entry.size ?? 0)} bytes`"
		>
			<HardDrive class="size-3.5 shrink-0 text-accent" />{{ size }}
		</li>
		<li v-if="pid">
			<a
				:href="pid"
				target="_blank"
				rel="noreferrer"
				:title="`Resolve the persistent identifier ${entry.pid}`"
				class="badge-link"
			>
				<Fingerprint class="size-3.5 shrink-0" />PID<ExternalLink class="size-3 shrink-0" />
			</a>
		</li>
		<li v-if="downloads.length > 0">
			<button
				type="button"
				:title="downloadsTitle"
				class="badge-link"
				@click="saveDownloads"
			>
				<FileDown class="size-3.5 shrink-0" />{{ formatCount(downloads.length) }}
				download {{ downloads.length === 1 ? "link" : "links" }}
			</button>
		</li>
	</ul>
</template>
