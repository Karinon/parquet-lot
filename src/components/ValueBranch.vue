<script setup lang="ts">
import { computed, ref } from "vue";
import type { Value } from "../dataset/values";
import { findDataLinks } from "../gridlook";
import GridlookLink from "./GridlookLink.vue";
import ValueTree from "./ValueTree.vue";

const props = defineProps<{ label: string; value: Value }>();

/** Larger branches start closed to keep the details readable. */
const MAX_OPEN_ITEMS = 3;

const count = computed(() => Object.keys(props.value ?? {}).length);
const open = ref(count.value <= MAX_OPEN_ITEMS);
/** Offered here while the URL itself is hidden. */
const gridlook = computed(() => {
	const links = open.value ? [] : findDataLinks(props.value);
	return links.length === 1 ? links[0]?.href : undefined;
});

function onToggle(event: Event) {
	open.value = (event.target as HTMLDetailsElement).open;
}
</script>

<template>
	<details :open="open" @toggle="onToggle">
		<summary class="break-all">
			<span class="text-muted">{{ label }}</span>
			<span class="mx-2 text-xs text-muted">({{ count }})</span>
			<GridlookLink v-if="gridlook" :href="gridlook" />
		</summary>
		<div v-if="open" class="mt-1 ml-1.5 border-l border-line pl-4">
			<ValueTree :value="value" />
		</div>
	</details>
</template>
