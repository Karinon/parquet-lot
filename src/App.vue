<script setup lang="ts">
import { FileDown } from "@lucide/vue";
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { openLocalFile } from "./localFiles";
import { sourceKey } from "./locations";

const router = useRouter();
const dragging = ref(false);

/** Accepts files dropped anywhere on the page. */
function listenForDrops() {
	window.addEventListener("dragover", (event) => {
		event.preventDefault();
		dragging.value = true;
	});
	window.addEventListener("dragleave", (event) => {
		if (!event.relatedTarget) dragging.value = false;
	});
	window.addEventListener("drop", (event) => {
		event.preventDefault();
		dragging.value = false;
		const file = event.dataTransfer?.files[0];
		if (file) openLocalFile(router, file);
	});
}

onMounted(listenForDrops);
</script>

<template>
	<RouterView v-slot="{ Component, route }">
		<!-- Another file gets a new view; another selection does not. -->
		<component :is="Component" :key="sourceKey(route)" />
	</RouterView>
	<div
		v-if="dragging"
		class="pointer-events-none fixed inset-3 z-20 grid place-items-center rounded-xl border-2 border-dashed border-accent bg-page/90 text-lg font-medium"
	>
		<span class="flex items-center gap-3"><FileDown class="size-6 text-accent" />Drop the file to open it</span>
	</div>
</template>
