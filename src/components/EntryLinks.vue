<script setup lang="ts">
import { Earth } from "@lucide/vue";
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import type { FileLinks } from "../dataset/useFileLinks";
import { formatCount } from "../format";
import { findNamePattern } from "../namePattern";
import GridlookLink from "./GridlookLink.vue";
import GridlookName from "./GridlookName.vue";

const props = defineProps<{
	rowNumber: number;
	links: FileLinks;
	detailsOpen: boolean;
}>();
const emit = defineEmits<{ openDetails: [] }>();

/** From this number on, links are only counted. */
const TOO_MANY_LINKS = 10;

const root = useTemplateRef("root");
const files = computed(() => props.links.get(props.rowNumber));
const found = computed(() =>
	typeof files.value === "object" ? files.value.gridlook : undefined,
);
const example = computed(() => found.value?.[0]);
const shared = computed(() => {
	if (!found.value) return null;
	const names = found.value.map((link) => link.name);
	// Files with the same name differ in their folder or server.
	return new Set(names).size === names.length
		? findNamePattern(names)
		: findNamePattern(found.value.map((link) => link.url));
});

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
		<p v-if="files === 'failed'" class="mt-3">
			The <GridlookName /> links could not be loaded.
		</p>
		<div
			v-else-if="found && example && found.length >= TOO_MANY_LINKS"
			class="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1"
		>
			<Earth class="size-3.5 shrink-0" />
			<span>{{ formatCount(found.length) }} files for <GridlookName />, too many to list here.</span>
			<GridlookLink :href="example.href" :name="example.name" label="Open one as an example" />
			<button
				v-if="!detailsOpen"
				type="button"
				class="font-medium text-accent hover:underline"
				@click="emit('openDetails')"
			>
				Find all in the details
			</button>
		</div>
		<template v-else-if="found && found.length > 0">
			<p class="mt-3 break-words">
				Open in <GridlookName />{{ " " }}
				<span v-if="shared" class="ml-1 break-all text-ink">{{ shared.pattern }}</span>
			</p>
			<ul class="mt-1 flex flex-wrap gap-1.5">
				<li v-for="(link, index) in found" :key="link.href" class="max-w-full">
					<GridlookLink :href="link.href" :name="link.name" :label="shared?.differences[index]" />
				</li>
			</ul>
		</template>
	</div>
</template>
