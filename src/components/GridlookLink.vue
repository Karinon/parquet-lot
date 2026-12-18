<script setup lang="ts">
import { Earth, ExternalLink } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
	href: string;
	/** Tells several links apart; leave it out where that is clear. */
	name?: string;
	/** Shown instead of the full name. */
	label?: string;
}>();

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
		class="badge-link"
	>
		<Earth class="size-3.5 shrink-0" />
		<span class="min-w-0" :class="name ? 'break-all' : 'whitespace-nowrap'">{{
			label ?? name ?? "Gridlook"
		}}</span>
		<ExternalLink class="size-3 shrink-0" />
	</a>
</template>
