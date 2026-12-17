<script setup lang="ts">
import { ChevronDown } from "@lucide/vue";
import { ref, shallowRef } from "vue";
import type { Dataset } from "../dataset/dataset";
import { explainError } from "../dataset/errors";
import type { Entry } from "../dataset/useFacetedSearch";
import type { GridlookLinks } from "../dataset/useGridlookLinks";
import type { SelectionControl } from "../dataset/useSelection";
import { formatValue, type Value } from "../dataset/values";
import { formatCount } from "../format";
import EntryLinks from "./EntryLinks.vue";
import FieldValue from "./FieldValue.vue";
import ValueTree from "./ValueTree.vue";

const props = defineProps<{
	entry: Entry;
	dataset: Dataset;
	control: SelectionControl;
	links: GridlookLinks;
}>();

const open = ref(false);
const details = shallowRef<Value>(null);
const error = ref<string | null>(null);

async function toggle() {
	open.value = !open.value;
	if (!open.value || details.value) return;
	error.value = null;
	try {
		details.value = await props.dataset.readEntry(props.entry.rowNumber);
	} catch (cause) {
		error.value = explainError(cause);
	}
}
</script>

<template>
	<article class="rounded-xl border border-line bg-surface px-5 py-4">
		<div class="flex items-start justify-between gap-4">
			<h3 class="min-w-0 font-medium break-words">
				{{
					formatValue(entry.title) || `Row ${formatCount(entry.rowNumber + 1)}`
				}}
			</h3>
			<button
				type="button"
				class="flex shrink-0 items-center gap-1 text-sm font-medium text-accent hover:underline"
				:aria-expanded="open"
				@click="toggle"
			>
				{{ open ? "Hide details" : "Details" }}<ChevronDown class="size-4 transition-transform" :class="{ 'rotate-180': open }" />
			</button>
		</div>
		<dl
			class="mt-3 grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-5 gap-y-2 text-sm"
		>
			<div v-for="field in entry.fields" :key="field.column.id" class="min-w-0">
				<dt class="truncate text-xs text-muted" :title="field.column.id">
					{{ field.column.id }}
				</dt>
				<dd class="truncate">
					<FieldValue
						:column="field.column"
						:value="field.value"
						:control="control"
					/>
				</dd>
			</div>
		</dl>
		<EntryLinks
			:row-number="entry.rowNumber"
			:links="links"
			:details-open="open"
			@open-details="toggle"
		/>
		<div v-if="open" class="mt-3 border-t border-line pt-3 text-sm">
			<p v-if="error" role="alert" class="text-danger">{{ error }}</p>
			<ValueTree v-else-if="details" :value="details" />
			<p v-else class="text-muted">Loading…</p>
		</div>
	</article>
</template>
