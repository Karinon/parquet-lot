<script setup lang="ts">
import { SquareParking } from "@lucide/vue";
</script>

<!-- Header of every page below the start page; its corner leads back there. -->
<template>
	<header class="sticky top-0 z-10 border-b border-line bg-surface">
		<div
			class="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3"
		>
			<RouterLink
				:to="{ name: 'start' }"
				title="Back to the start page"
				class="-mx-2 -my-1 flex items-center gap-2 rounded-md px-2 py-1 font-semibold whitespace-nowrap text-accent hover:bg-hover"
			>
				<SquareParking class="size-5" />
				Parquet Lot
			</RouterLink>
			<slot />
		</div>
	</header>
</template>
