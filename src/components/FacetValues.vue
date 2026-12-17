<script setup lang="ts">
import { Plus } from "@lucide/vue";
import { computed } from "vue";
import type { ValuesFilter } from "../dataset/filters";
import type { Facet } from "../dataset/useFacetedSearch";
import { formatCount, formatShare } from "../format";

const props = defineProps<{
	facet: Facet;
	filter: ValuesFilter | undefined;
}>();
const emit = defineEmits<{
	search: [text: string];
	more: [];
	filter: [filter: ValuesFilter];
}>();

/** Short lists are quicker to scan than to search. */
const MIN_VALUES_FOR_SEARCH = 10;

const selected = computed(() => props.filter?.selected ?? []);
const searchable = computed(
	() =>
		props.facet.search !== "" || props.facet.valueCount > MIN_VALUES_FOR_SEARCH,
);
const hiddenCount = computed(
	() => props.facet.valueCount - props.facet.values.length,
);

/** Lists can contain a value several times, hence the limit. */
function share(count: number): number {
	const { entryCount } = props.facet;
	return entryCount > 0 ? Math.min(1, count / entryCount) : 0;
}

function toggle(value: string | null) {
	emit("filter", {
		kind: "values",
		selected: selected.value.includes(value)
			? selected.value.filter((item) => item !== value)
			: [...selected.value, value],
	});
}
</script>

<template>
	<input
		v-if="searchable"
		type="search"
		class="field mb-2 w-full py-1"
		placeholder="Find a value"
		:aria-label="`Find a value of ${facet.column.id}`"
		:value="facet.search"
		@input="emit('search', ($event.target as HTMLInputElement).value)"
	/>
	<ul class="max-h-96 overflow-y-auto">
		<li v-for="item in facet.values" :key="String(item.value)">
			<label
				class="relative isolate flex cursor-pointer items-start gap-2 rounded-md px-1 py-1 text-sm hover:bg-hover"
				:title="`${formatShare(share(item.count))} of the entries`"
			>
				<span
					v-if="item.count > 0"
					class="absolute inset-y-px left-0 -z-10 min-w-0.5 rounded-sm bg-accent/12"
					:style="{ width: `${share(item.count) * 100}%` }"
				/>
				<input
					type="checkbox"
					class="mt-0.5 size-4 shrink-0 accent-accent"
					:checked="selected.includes(item.value)"
					@change="toggle(item.value)"
				/>
				<span
					class="min-w-0 flex-1 break-words"
					:class="{ 'text-muted italic': item.value === null || item.value === '' }"
				>
					{{ item.value === null ? "no value" : item.value || "empty text" }}
				</span>
				<span class="text-xs leading-5 text-muted tabular-nums">
					{{ formatCount(item.count) }}
				</span>
			</label>
		</li>
	</ul>
	<p
		v-if="!facet.loading && facet.values.length === 0"
		class="px-1 text-sm text-muted"
	>
		No values found
	</p>
	<button
		v-if="hiddenCount > 0"
		type="button"
		class="mt-1 flex items-center gap-1.5 rounded-md px-1 py-1 text-sm font-medium text-accent hover:underline"
		@click="emit('more')"
	>
		<Plus class="size-4" />Show more ({{ formatCount(hiddenCount) }} hidden)
	</button>
</template>
