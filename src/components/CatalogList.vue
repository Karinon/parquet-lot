<script setup lang="ts">
import { ChevronRight, Database, RotateCw } from "@lucide/vue";
import { ref, shallowRef } from "vue";
import { type Catalog, getCatalog } from "../catalog";
import { browseUrl } from "../locations";

const catalog = shallowRef<Catalog | null>(null);
const failed = ref(false);

async function load() {
	failed.value = false;
	try {
		catalog.value = await getCatalog();
	} catch {
		failed.value = true;
	}
}

void load();
</script>

<template>
	<section class="rounded-xl border border-line bg-surface p-6">
		<h2 class="flex items-center gap-2 font-semibold"><Database class="size-5 text-accent" />{{ catalog?.title ?? "Datasets" }}</h2>
		<ul v-if="catalog" class="mt-3 grid gap-2">
			<li v-for="dataset in catalog.datasets" :key="dataset.url">
				<RouterLink
					:to="browseUrl(dataset.url)"
					class="flex items-center justify-between gap-3 rounded-md border border-line px-4 py-3 text-sm font-medium hover:border-accent hover:bg-hover"
				>
					<span class="min-w-0 break-words">{{ dataset.title }}</span>
					<ChevronRight class="size-4 shrink-0 text-accent" />
				</RouterLink>
			</li>
		</ul>
		<div
			v-else-if="failed"
			class="mt-3 flex items-center justify-between gap-3"
		>
			<p class="text-sm text-muted" role="alert">
				The list of datasets could not be loaded. You can still open your own
				file.
			</p>
			<button type="button" class="button shrink-0" @click="load">
				<RotateCw />Try again
			</button>
		</div>
		<p v-else class="mt-3 text-sm text-muted">Loading the list…</p>
	</section>
</template>
