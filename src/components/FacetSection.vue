<script setup lang="ts">
import { ChevronRight, Download } from "@lucide/vue";
import { computed } from "vue";
import { type Filter, isEmptyFilter } from "../dataset/filters";
import type { Facet } from "../dataset/useFacetedSearch";
import { formatBytes, formatCount } from "../format";
import FacetRange from "./FacetRange.vue";
import FacetValues from "./FacetValues.vue";
import KindIcon from "./KindIcon.vue";

const props = defineProps<{
	facet: Facet;
	filter: Filter | undefined;
	/** Whether opening the facet downloads its column. */
	remote: boolean;
}>();
const emit = defineEmits<{
	toggle: [];
	search: [text: string];
	more: [];
	filter: [filter: Filter];
}>();

/** Downloads from this size on are announced. */
const NOTABLE_DOWNLOAD = 1_000_000;

const active = computed(() => props.filter && !isEmptyFilter(props.filter));
/** Number of different values; unknown for a closed facet that is outdated. */
const valueCount = computed(() => {
	const { column, open, loaded, loading, valueCount } = props.facet;
	if (column.range || !loaded || (loading && !open)) return null;
	return `${formatCount(valueCount)} ${valueCount === 1 ? "value" : "values"}`;
});
const download = computed(() => {
	const { open, loaded, column } = props.facet;
	return props.remote && !open && !loaded && column.bytes >= NOTABLE_DOWNLOAD
		? formatBytes(column.bytes)
		: null;
});
</script>

<template>
	<section class="border-b border-line py-1">
		<h2>
			<button
				type="button"
				class="flex w-full items-center gap-2 rounded-md px-1 py-2 text-left text-sm font-semibold hover:bg-hover"
				:aria-expanded="facet.open"
				@click="emit('toggle')"
			>
				<ChevronRight class="size-4 shrink-0 text-muted transition-transform" :class="{ 'rotate-90': facet.open }" />
<KindIcon :kind="facet.column.kind" class="size-4" />
				<span class="min-w-0 flex-1 break-words">{{ facet.column.id }}</span>
				<span v-if="download" class="flex items-center gap-1 text-xs font-normal text-muted" :title="`Opening this loads ${download}`"><Download class="size-3.5" />{{ download }}</span>
				<span
					v-if="valueCount"
					class="text-xs font-normal whitespace-nowrap text-muted tabular-nums"
				>
					{{ valueCount }}
				</span>
				<span v-if="active" class="size-2 rounded-full bg-accent">
					<span class="sr-only">(filter active)</span>
				</span>
			</button>
		</h2>
		<div
			v-if="facet.open"
			class="pt-1 pb-3 transition-opacity"
			:class="{ 'opacity-50': facet.loading }"
			:aria-busy="facet.loading"
		>
			<FacetRange
				v-if="facet.column.range"
				:facet="facet"
				:filter="filter?.kind === 'range' ? filter : undefined"
				@filter="emit('filter', $event)"
			/>
			<FacetValues
				v-else
				:facet="facet"
				:filter="filter?.kind === 'values' ? filter : undefined"
				@search="emit('search', $event)"
				@more="emit('more')"
				@filter="emit('filter', $event)"
			/>
		</div>
	</section>
</template>
