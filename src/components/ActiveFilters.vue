<script setup lang="ts">
import { FilterX, Search, X } from "@lucide/vue";
import { computed } from "vue";
import type { Column, ColumnKind } from "../dataset/columns";
import type { Filter, Filters } from "../dataset/filters";
import KindIcon from "./KindIcon.vue";

const props = defineProps<{
	text: string;
	filters: Filters;
	columns: Column[];
}>();
const emit = defineEmits<{
	change: [column: Column, filter: Filter];
	clearText: [];
	clearAll: [];
}>();

interface Chip {
	key: string;
	/** Missing for the text search. */
	kind?: ColumnKind;
	label: string;
	value: string;
	remove: () => void;
}

const chips = computed(() => {
	const result: Chip[] = [];
	if (props.text) {
		result.push({
			key: "text",
			label: "Text",
			value: props.text,
			remove: () => emit("clearText"),
		});
	}
	for (const column of props.columns) {
		const filter = props.filters[column.id];
		if (filter?.kind === "values") {
			for (const value of filter.selected) {
				result.push({
					key: JSON.stringify([column.id, value]),
kind: column.kind,
					label: column.id,
					value: value === null ? "no value" : value || "empty text",
					remove: () =>
						emit("change", column, {
							kind: "values",
							selected: filter.selected.filter((item) => item !== value),
						}),
				});
			}
		} else if (filter) {
			result.push({
				key: JSON.stringify([column.id]),
kind: column.kind,
				label: column.id,
				value: describeRange(filter.min, filter.max),
				remove: () => emit("change", column, { kind: "range", min: "", max: "" }),
			});
		}
	}
	return result;
});

function describeRange(min: string, max: string): string {
	if (min === max) return min;
	if (min && max) return `${min} to ${max}`;
	return min ? `from ${min}` : `up to ${max}`;
}
</script>

<template>
	<ul
		v-if="chips.length > 0"
		class="flex flex-wrap items-center gap-2"
		aria-label="Active filters"
	>
		<li v-for="chip in chips" :key="chip.key" class="max-w-full">
			<button
				type="button"
				class="flex max-w-full items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-sm hover:bg-hover"
				:aria-label="`Remove filter ${chip.label}: ${chip.value}`"
				@click="chip.remove()"
			>
				<KindIcon v-if="chip.kind" :kind="chip.kind" class="size-3.5" /><Search v-else class="size-3.5 shrink-0 text-muted" /><span class="text-muted">{{ chip.label }}</span>
				<span class="truncate font-medium">{{ chip.value }}</span>
				<X class="size-3.5 shrink-0" />
			</button>
		</li>
		<li>
			<button
				type="button"
				class="flex items-center gap-1.5 px-2 py-1 text-sm font-medium text-accent hover:underline"
				@click="emit('clearAll')"
			>
				<FilterX class="size-4" />Clear all
</button>
		</li>
	</ul>
</template>
