<script setup lang="ts">
import { Earth, ExternalLink } from "@lucide/vue";
import { computed } from "vue";

/** The name tells several links apart; leave it out where that is clear. */
const props = defineProps<{ href: string; name?: string }>();

const description = computed(() =>
	props.name ? `Open ${props.name} in Gridlook` : "Open in Gridlook",
);
</script>

<template>
	<a
		:href="href"
		target="_blank"
		rel="noreferrer"
		:title="description"
		:aria-label="description"
		class="inline-flex max-w-full items-center gap-1 rounded-md border border-line bg-surface px-2 text-xs leading-5 font-medium text-accent hover:border-accent hover:bg-hover"
	>
		<Earth class="size-3.5 shrink-0" />
		<span class="min-w-0" :class="name ? 'break-all' : 'whitespace-nowrap'">{{
			name ?? "Gridlook"
		}}</span>
		<ExternalLink class="size-3 shrink-0" />
	</a>
</template>
