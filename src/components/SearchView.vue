<script setup lang="ts">
import { CodeXml, Download, FolderOpen, Search, SearchX, SlidersHorizontal, TriangleAlert } from "@lucide/vue";
import { computed, onUnmounted, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import { type CatalogDataset, findCatalogDataset } from "../catalog";
import type { Dataset } from "../dataset/dataset";
import { useExport } from "../dataset/useExport";
import { useFacetedSearch } from "../dataset/useFacetedSearch";
import { useFileLinks } from "../dataset/useFileLinks";
import { useFileLists } from "../dataset/useFileLists";
import { useSelection } from "../dataset/useSelection";
import { formatBytes, formatCount } from "../format";
import ActiveFilters from "./ActiveFilters.vue";
import EntryCard from "./EntryCard.vue";
import ExportPanel from "./ExportPanel.vue";
import FacetSection from "./FacetSection.vue";
import IntakeEsmSnippet from "./IntakeEsmSnippet.vue";
import PageNavigation from "./PageNavigation.vue";
import SiteHeader from "./SiteHeader.vue";
import SortControl from "./SortControl.vue";

const props = defineProps<{ dataset: Dataset }>();

const control = useSelection(props.dataset.columns);
const { selection } = control;
const search = useFacetedSearch(props.dataset, selection);
const links = useFileLinks(props.dataset);
const exporter = useExport(props.dataset);
const fileLists = useFileLists(props.dataset);
const exportShown = ref(false);
const pythonShown = ref(false);

/** Files from the catalog can be opened with its intake-esm description. */
const catalogDataset = shallowRef<CatalogDataset>();
const sourceUrl = useRoute().query.url;
if (typeof sourceUrl === "string") {
	findCatalogDataset(sourceUrl).then(
		(found) => {
			catalogDataset.value = found;
		},
		() => {},
	);
}
const {
	pageCount,
	total,
	volume,
	entries,
	entryBefore,
	entriesLoading,
	error,
	facets,
} = search;

const TYPING_PAUSE = 350;
/** Searching a remote file starts on request if it loads more than this. */
const MAX_UNASKED_DOWNLOAD = 10_000_000;

const textBytes = props.dataset.columns
	.filter((column) => column.kind === "text")
	.reduce((sum, column) => sum + column.bytes, 0);
const searchOnRequest =
	props.dataset.loaded !== null && textBytes > MAX_UNASKED_DOWNLOAD;
const loaded = computed(() => props.dataset.loaded?.value ?? null);
const textInput = ref(selection.value.text);
const facetsShown = ref(false);
let typingTimer: number | undefined;

function applyText() {
	clearTimeout(typingTimer);
	const text = textInput.value.trim();
	const { text: before } = selection.value;
	if (text === before) return;
	// Refining a search should not take several steps to go back.
	control.select({ text }, { replace: before !== "" && text !== "" });
}

function onTyping() {
	clearTimeout(typingTimer);
	if (searchOnRequest && textInput.value) return;
	typingTimer = window.setTimeout(applyText, TYPING_PAUSE);
}

/** Changes how the page looks, so it stays and "back" skips this. */
function toggleChanges() {
	const { page, showChanges } = selection.value;
	control.select({ page, showChanges: !showChanges }, { replace: true });
}

onUnmounted(() => clearTimeout(typingTimer));

// The outcome of collecting a list belongs to the selection it was made for.
watch(selection, () => {
	if (["done", "failed"].includes(fileLists.state.value.kind)) {
		fileLists.cancel();
	}
});

// Reflect changes from elsewhere, such as "Clear all" or going back.
watch(
	() => selection.value.text,
	(value) => {
		if (value !== textInput.value.trim()) textInput.value = value;
	},
);
</script>

<template>
	<SiteHeader>
		<div class="min-w-0 flex-1 basis-64">
			<h1 class="truncate font-semibold" :title="dataset.name">
				{{ dataset.name }}
			</h1>
			<p class="text-xs text-muted">
				{{ formatCount(dataset.rowCount) }} entries ·
				<template v-if="loaded !== null">
					{{ formatBytes(loaded) }} of
				</template>
				{{ formatBytes(dataset.size) }}
				<template v-if="loaded !== null">loaded</template> ·
				{{
					dataset.geoVersion
						? `GeoParquet ${dataset.geoVersion}`
						: "Parquet without GeoParquet metadata"
				}}
			</p>
		</div>
		<!-- biome-ignore lint/a11y/useSemanticElements: Vue takes <search> for a component. -->
		<form
			role="search"
			class="min-w-0 flex-1 basis-80"
			@submit.prevent="applyText"
		>
			<div class="relative"><Search class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" /><input v-model="textInput" type="search" class="field w-full pl-8" placeholder="Search in all text columns" aria-label="Search in all text columns" @input="onTyping" /></div>
			<p
				v-if="searchOnRequest && textInput && textInput.trim() !== selection.text"
				class="mt-1 text-xs text-muted"
			>
				Press Enter to search. The first search loads
				{{ formatBytes(textBytes) }} or more.
			</p>
		</form>
		<RouterLink :to="{ name: 'start' }" class="button">
			<FolderOpen />Open another file
		</RouterLink>
	</SiteHeader>

	<div
		class="mx-auto grid max-w-7xl items-start gap-x-8 gap-y-4 px-4 py-5 lg:grid-cols-[18rem_minmax(0,1fr)]"
	>
		<button
			type="button"
			class="button lg:hidden"
			:aria-expanded="facetsShown"
			@click="facetsShown = !facetsShown"
		>
			<SlidersHorizontal />{{ facetsShown ? "Hide filters" : "Show filters" }}
		</button>
		<aside
			class="lg:block"
			:class="{ hidden: !facetsShown }"
			aria-label="Filters"
		>
			<FacetSection
				v-for="facet in facets"
				:key="facet.column.id"
				:facet="facet"
				:filter="selection.filters[facet.column.id]"
				:remote="dataset.loaded !== null"
				@toggle="search.toggleFacet(facet)"
				@search="search.searchFacet(facet, $event)"
				@more="search.showMoreValues(facet)"
				@filter="control.setFilter(facet.column, $event)"
			/>
			<p v-if="facets.length === 0" class="text-sm text-muted">
				This file has no columns to filter by.
			</p>
		</aside>

		<main class="grid min-w-0 gap-4">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<p class="text-lg font-semibold tabular-nums" aria-live="polite">
					{{ formatCount(total) }} {{ total === 1 ? "entry" : "entries" }}
					<span
						v-if="volume !== null"
						class="font-normal text-muted"
						title="Size of all their files"
						>· {{ formatBytes(volume) }}</span
					>
				</p>
				<div class="flex flex-wrap items-center gap-3">
					<label class="flex cursor-pointer items-center gap-2 text-sm">
						<input
							type="checkbox"
							class="size-4 accent-accent"
							:checked="selection.showChanges"
							@change="toggleChanges"
						/>
						Highlight changes from row above
					</label>
					<SortControl
						:sorting="selection.sorting"
						:columns="search.sortColumns"
						@change="control.select({ sorting: $event })"
					/>
					<button
						v-if="catalogDataset?.intakeEsm"
						type="button"
						class="button aria-expanded:border-accent aria-expanded:bg-accent aria-expanded:text-on-accent aria-expanded:hover:bg-accent aria-expanded:hover:opacity-90"
						title="Python code that opens the selected files with intake-esm"
						:aria-expanded="pythonShown"
						@click="pythonShown = !pythonShown"
					>
						<CodeXml />Python
					</button>
					<button
						type="button"
						class="button"
						:aria-expanded="exportShown"
						@click="exportShown = !exportShown"
					>
						<Download />Export
					</button>
				</div>
			</div>
			<IntakeEsmSnippet
				v-if="pythonShown && catalogDataset"
				:project="catalogDataset.id"
				:selection="selection"
				:columns="dataset.columns"
			/>
			<ExportPanel
				v-if="exportShown"
				:dataset="dataset"
				:selection="selection"
				:total="total"
				:loading="entriesLoading"
				:control="exporter"
				:volume="volume"
				:lists="fileLists"
			/>
			<ActiveFilters
				:text="selection.text"
				:filters="selection.filters"
				:columns="dataset.columns"
				@clear-text="control.select({ text: '' })"
				@change="control.setFilter"
				@clear-all="control.select({ text: '', filters: {} })"
			/>
			<p
				v-if="error"
				role="alert"
				class="flex items-start gap-2 rounded-md border border-danger px-4 py-3 text-sm text-danger"
><TriangleAlert class="mt-0.5 size-4 shrink-0" /><span class="min-w-0 break-words">{{ error }}</span>
			</p>
			<ol
				class="grid gap-3 transition-opacity"
				:class="{ 'opacity-50': entriesLoading }"
				:aria-busy="entriesLoading"
			>
				<li v-for="(entry, index) in entries" :key="entry.rowNumber" class="min-w-0">
					<EntryCard :entry="entry" :dataset="dataset" :control="control" :links="links" :previous="selection.showChanges ? (entries[index - 1] ?? entryBefore) : undefined" />
				</li>
			</ol>
			<p
				v-if="!entriesLoading && entries.length === 0 && !error"
				class="rounded-xl border border-line bg-surface px-5 py-10 text-center text-muted"
><SearchX class="mx-auto mb-3 size-8" />
				{{
					total > 0
						? "This page is past the end of the results."
						: "No entries match. Remove a filter to see more."
				}}
			</p>
			<PageNavigation
				v-if="pageCount > 1"
				:page="selection.page"
				:page-count="pageCount"
				:locate="(page) => control.locate({ page })"
			/>
		</main>
	</div>
</template>
