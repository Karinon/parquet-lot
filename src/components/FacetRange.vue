<script setup lang="ts">
import { computed } from "vue";
import type { RangeFilter } from "../dataset/filters";
import type { Facet } from "../dataset/useFacetedSearch";

const props = defineProps<{
	facet: Facet;
	filter: RangeFilter | undefined;
}>();
const emit = defineEmits<{ filter: [filter: RangeFilter] }>();

const isNumber = computed(() =>
	["integer", "number"].includes(props.facet.column.kind),
);
const inputAttributes = computed(() =>
	isNumber.value
		? { type: "number", step: "any" }
		: { type: "date", max: "9999-12-31" },
);
function change(bound: "min" | "max", event: Event) {
	emit("filter", {
		kind: "range",
		min: props.filter?.min ?? "",
		max: props.filter?.max ?? "",
		[bound]: (event.target as HTMLInputElement).value,
	});
}
</script>

<template>
	<div class="grid grid-cols-2 gap-2 px-1">
		<label class="grid min-w-0 gap-1 text-xs text-muted">
			From
			<input
				v-bind="inputAttributes"
				class="field w-full min-w-0 px-2 py-1"
				:value="filter?.min ?? ''"
				@change="change('min', $event)"
			/>
		</label>
		<label class="grid min-w-0 gap-1 text-xs text-muted">
			To
			<input
				v-bind="inputAttributes"
				class="field w-full min-w-0 px-2 py-1"
				:value="filter?.max ?? ''"
				@change="change('max', $event)"
			/>
		</label>
	</div>
	<p class="mt-2 px-1 text-xs text-muted tabular-nums">
		{{
			facet.extent
				? `Available: ${facet.extent.min} to ${facet.extent.max}`
				: facet.loading
					? "…"
					: "No values"
		}}
	</p>
</template>
