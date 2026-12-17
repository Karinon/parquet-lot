<script setup lang="ts">
import { House, RotateCw, TriangleAlert, X } from "@lucide/vue";
import { computed, onUnmounted, ref, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import FilePicker from "../components/FilePicker.vue";
import SearchView from "../components/SearchView.vue";
import SiteHeader from "../components/SiteHeader.vue";
import { type Dataset, openDataset } from "../dataset/dataset";
import { fileNameFromUrl, openRemote, type Progress } from "../dataset/remote";
import { formatBytes } from "../format";
import { localFiles, openLocalFile } from "../localFiles";

/** Opens the file named in the URL. A view only ever shows one file. */
const router = useRouter();
const { query } = useRoute();
const url = typeof query.url === "string" ? query.url : null;
const fileName = typeof query.file === "string" ? query.file : "";
const validUrl = url !== null && /^https?:/.test(url) && URL.canParse(url);
const name = url === null ? fileName : validUrl ? fileNameFromUrl(url) : url;

const dataset = shallowRef<Dataset | null>(null);
const progress = ref<Progress | null>(null);
const error = ref<string | null>(null);
const localFile = computed(() => localFiles.get(fileName));
const waitingForFile = computed(() => url === null && !localFile.value);
let abort = new AbortController();

async function open() {
	abort.abort();
	abort = new AbortController();
	const { signal } = abort;
	const previous = dataset.value;
	dataset.value = null;
	error.value = null;
	progress.value = null;
	await previous?.close();
	try {
		const file = await getFile(signal);
		if (!file || signal.aborted) return;
		progress.value = null;
		const opened = await openDataset(name, file);
		if (signal.aborted) return await opened.close();
		dataset.value = opened;
	} catch (cause) {
		if (signal.aborted) return;
		error.value = cause instanceof Error ? cause.message : String(cause);
	}
}

async function getFile(signal: AbortSignal) {
	if (url === null) return localFile.value;
	if (!validUrl) throw new Error("This is not a valid web address.");
	return openRemote(
		url,
		(value) => {
			if (!signal.aborted) progress.value = value;
		},
		signal,
	);
}

const status = computed(() => {
	if (!progress.value) return "Reading the file…";
	const { loaded, total } = progress.value;
	return total
		? `Downloading ${formatBytes(loaded)} of ${formatBytes(total)}`
		: `Downloading ${formatBytes(loaded)}`;
});

// Local files may be chosen later, or replaced by one with the same name.
watch(localFile, open, { immediate: true });
document.title = `${name} – Parquet Lot`;

onUnmounted(() => {
	abort.abort();
	document.title = "Parquet Lot";
	void dataset.value?.close();
});
</script>

<template>
	<SearchView v-if="dataset" :dataset="dataset" />
	<template v-else>
		<SiteHeader />
		<main class="mx-auto max-w-xl px-5 py-16">
			<section class="grid gap-4 rounded-xl border border-line bg-surface p-6">
				<h1 class="font-medium break-all">{{ name || "No file" }}</h1>
				<template v-if="waitingForFile">
					<p class="text-sm text-muted">
						This link belongs to a file on a computer, which the page cannot open
						by itself. Choose the file to continue with the same selection.
					</p>
					<div class="flex flex-wrap items-center gap-3">
						<FilePicker @file="openLocalFile(router, $event)" />
						<RouterLink :to="{ name: 'start' }" class="button">
							<House />Back to start
						</RouterLink>
					</div>
				</template>
				<template v-else-if="error">
					<p role="alert" class="flex items-start gap-2 text-sm text-danger"><TriangleAlert class="mt-0.5 size-4 shrink-0" /><span class="min-w-0 break-words">{{ error }}</span></p>
					<div class="flex flex-wrap gap-3">
						<button type="button" class="button-primary" @click="open">
							<RotateCw />Try again
						</button>
						<RouterLink :to="{ name: 'start' }" class="button">
							<House />Back to start
						</RouterLink>
					</div>
				</template>
				<template v-else>
					<progress
						class="h-2 w-full accent-accent"
						aria-label="Loading"
						:max="progress?.total ?? undefined"
						:value="progress?.total ? progress.loaded : undefined"
					/>
					<div class="flex items-center justify-between gap-3">
						<span class="text-sm text-muted tabular-nums" aria-live="polite">
							{{ status }}
						</span>
						<RouterLink :to="{ name: 'start' }" class="button"><X />Cancel</RouterLink>
					</div>
				</template>
			</section>
		</main>
	</template>
</template>
