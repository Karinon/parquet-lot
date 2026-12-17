<script setup lang="ts">
import { Earth } from "@lucide/vue";
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import type { GridlookLinks } from "../dataset/useGridlookLinks";
import { formatCount } from "../format";
import GridlookLink from "./GridlookLink.vue";

const props = defineProps<{
	rowNumber: number;
	links: GridlookLinks;
	detailsOpen: boolean;
}>();
const emit = defineEmits<{ openDetails: [] }>();

/** From this number on, links are only counted. */
const TOO_MANY_LINKS = 10;

const root = useTemplateRef("root");
const found = computed(() => props.links.get(props.rowNumber));

onMounted(() => {
	if (root.value) props.links.observe(root.value, props.rowNumber);
});
onBeforeUnmount(() => {
	if (root.value) props.links.unobserve(root.value);
});
</script>

<template>
	<!-- Always present, because its position decides when the links are loaded. -->
	<div ref="root" class="text-xs text-muted">
		<p v-if="found === 'failed'" class="mt-3">
			The Gridlook links could not be loaded.
		</p>
		<p
			v-else-if="found && found.length >= TOO_MANY_LINKS"
			class="mt-3 flex flex-wrap items-center gap-x-1.5"
		>
			<Earth class="size-3.5 shrink-0" />
			{{ formatCount(found.length) }} files for Gridlook, too many to list here.
			<button
				v-if="!detailsOpen"
				type="button"
				class="font-medium text-accent hover:underline"
				@click="emit('openDetails')"
			>
				Find them in the details
			</button>
		</p>
		<template v-else-if="found && found.length > 0">
			<p class="mt-3">Open in Gridlook</p>
			<ul class="mt-1 flex flex-wrap gap-1.5">
				<li v-for="link in found" :key="link.href" class="max-w-full">
					<GridlookLink :href="link.href" :name="link.name" />
				</li>
			</ul>
		</template>
	</div>
</template>
