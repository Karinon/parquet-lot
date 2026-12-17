<script setup lang="ts">
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import type { RouteLocationRaw } from "vue-router";
import { formatCount } from "../format";

defineProps<{
	page: number;
	pageCount: number;
	locate: (page: number) => RouteLocationRaw;
}>();
</script>

<template>
	<nav
		class="flex items-center justify-center gap-4 py-2 text-sm"
		aria-label="Pages"
	>
		<RouterLink
			v-if="page > 1"
			:to="locate(Math.min(page - 1, pageCount))"
			class="button"
			rel="prev"
		>
			<ChevronLeft />Previous
		</RouterLink>
		<span class="text-muted tabular-nums">
			Page {{ formatCount(page) }} of {{ formatCount(pageCount) }}
		</span>
		<RouterLink
			v-if="page < pageCount"
			:to="locate(page + 1)"
			class="button"
			rel="next"
>
Next<ChevronRight />
		</RouterLink>
	</nav>
</template>
