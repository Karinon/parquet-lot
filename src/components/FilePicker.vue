<script setup lang="ts">
import { FolderOpen } from "@lucide/vue";
import { ref } from "vue";

const emit = defineEmits<{ file: [file: File] }>();

const input = ref<HTMLInputElement>();

function onChosen() {
	const file = input.value?.files?.[0];
	if (file) emit("file", file);
}
</script>

<template>
	<button type="button" class="button-primary" @click="input?.click()">
		<FolderOpen />Choose a file
	</button>
	<input
		ref="input"
		type="file"
		accept=".parquet,.geoparquet,.parq"
		class="hidden"
		aria-label="GeoParquet file"
		@change="onChosen"
	/>
</template>
