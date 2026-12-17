<script setup lang="ts">
import { ArrowDownWideNarrow, ArrowUpNarrowWide } from "@lucide/vue";
import type { Column } from "../dataset/columns";
import type { Sorting } from "../dataset/selection";

const props = defineProps<{ sorting: Sorting; columns: Column[] }>();
const emit = defineEmits<{ change: [sorting: Sorting] }>();

function changeColumn(event: Event) {
	const column = (event.target as HTMLSelectElement).value;
	emit("change", { ...props.sorting, column });
}
</script>

<template>
	<div class="flex items-center gap-2 text-sm">
		<label for="sort" class="text-muted">Sort by</label>
		<select
			id="sort"
			class="field max-w-52"
			:value="sorting.column"
			@change="changeColumn"
		>
			<option value="">Order in file</option>
			<option v-for="column in columns" :key="column.id" :value="column.id">
				{{ column.id }}
			</option>
		</select>
		<button
			v-if="sorting.column"
			type="button"
			class="button"
			@click="emit('change', { ...sorting, descending: !sorting.descending })"
		>
			<component :is="sorting.descending ? ArrowDownWideNarrow : ArrowUpNarrowWide" />{{ sorting.descending ? "Descending" : "Ascending" }}
		</button>
	</div>
</template>
