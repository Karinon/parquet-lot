<script setup lang="ts">
import { ArrowRight, CodeXml, FileUp } from "@lucide/vue";
import { ref } from "vue";
import { useRouter } from "vue-router";
import AppLogo from "../components/AppLogo.vue";
import CatalogList from "../components/CatalogList.vue";
import FilePicker from "../components/FilePicker.vue";
import { openLocalFile } from "../localFiles";
import { browseUrl } from "../locations";

const router = useRouter();

const SOURCE_CODE_URL = "https://github.com/Karinon/parquet-lot";
const url = ref("");
</script>

<template>
	<main class="mx-auto grid min-h-dvh max-w-xl content-center gap-6 px-5 py-10">
		<header class="grid gap-2">
			<h1 class="flex items-center gap-3 text-3xl font-bold tracking-tight"><AppLogo class="size-12" />Parquet Lot</h1>
			<p class="text-muted">
				Pick a dataset or open your own GeoParquet file, then narrow down its
				entries with facets. Everything runs in your browser; local files are
				never uploaded.
			</p>
		</header>
		<CatalogList />
		<section class="grid gap-5 rounded-xl border border-line bg-surface p-6">
			<h2 class="flex items-center gap-2 font-semibold"><FileUp class="size-5 text-accent" />Your own file</h2>
			<div class="flex flex-wrap items-center gap-3">
				<FilePicker @file="openLocalFile(router, $event)" />
				<span class="text-sm text-muted">or drop it anywhere on this page</span>
			</div>
			<form
				class="grid gap-1.5 border-t border-line pt-5"
				@submit.prevent="router.push(browseUrl(url.trim()))"
			>
				<label for="url" class="text-sm font-medium">
					Open from a web address
				</label>
				<div class="flex gap-2">
					<input
						id="url"
						v-model="url"
						type="url"
						required
						placeholder="https://example.org/data.parquet"
						class="field min-w-0 flex-1"
					/>
					<button type="submit" class="button">Open<ArrowRight /></button>
				</div>
			</form>
		</section>
		<footer class="flex justify-center text-sm text-muted">
			<a
				:href="SOURCE_CODE_URL"
				target="_blank"
				rel="noreferrer"
				class="inline-flex items-center gap-1.5 hover:text-accent hover:underline"
			>
				<CodeXml class="size-4" />Source code on GitHub
			</a>
		</footer>
	</main>
</template>
