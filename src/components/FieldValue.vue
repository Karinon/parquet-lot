<script setup lang="ts">
import { computed } from "vue";
import type { Column } from "../dataset/columns";
import { isSelected, toggleValue } from "../dataset/selection";
import type { SelectionControl } from "../dataset/useSelection";
import { formatValue, type Value } from "../dataset/values";

const props = defineProps<{
	column: Column;
	value: Value;
	control: SelectionControl;
}>();

/** Every value with a link that selects it, or removes it from the selection. */
const items = computed(() => {
	const { column, value, control } = props;
	const filter = control.selection.value.filters[column.id];
	const values = Array.isArray(value) ? [...new Set(value)] : [value];
	return values.map((item) => {
		const text =
			formatValue(item) || (item === null ? "no value" : "empty text");
		const selected = isSelected(column, filter, item);
		const next = toggleValue(column, filter, item);
		return {
			text,
			selected,
			to: next && control.locateFilter(column, next),
			title: `${text} – ${selected ? "remove this filter" : "filter by this"}`,
		};
	});
});
</script>

<template>
	<span v-if="items.length === 0" class="text-muted">empty list</span>
	<template v-for="(item, index) in items" :key="index">
		<template v-if="index > 0">, </template>
		<RouterLink
			v-if="item.to"
			:to="item.to"
			:title="item.title"
			class="rounded-sm underline decoration-transparent underline-offset-2 hover:text-accent hover:decoration-current"
			:class="{ 'bg-accent-soft font-medium text-accent': item.selected }"
			>{{ item.text }}<span v-if="item.selected" class="sr-only">
				(selected)</span
			></RouterLink
		>
		<span v-else>{{ item.text }}</span>
	</template>
</template>
