<script setup lang="ts">
import { ChevronDown } from "@lucide/vue";
import { computed, ref, shallowRef } from "vue";
import type { Dataset } from "../dataset/dataset";
import { explainError } from "../dataset/errors";
import type { Entry } from "../dataset/useFacetedSearch";
import type { FileLinks } from "../dataset/useFileLinks";
import type { SelectionControl } from "../dataset/useSelection";
import { formatValue, type Value } from "../dataset/values";
import { formatCount } from "../format";
import { findTextChanges, type TextPart } from "../textChanges";
import EntryBadges from "./EntryBadges.vue";
import EntryLinks from "./EntryLinks.vue";
import FieldValue from "./FieldValue.vue";
import ValueTree from "./ValueTree.vue";

const props = defineProps<{
	entry: Entry;
	dataset: Dataset;
	control: SelectionControl;
	links: FileLinks;
	/** Entry to compare with; what differs from it is highlighted. */
	previous?: Entry;
}>();

const title = computed((): TextPart[] => {
	const { entry, previous } = props;
	const text = formatValue(entry.title);
	if (text === "") {
		const number = formatCount(entry.rowNumber + 1);
		return [{ text: `Row ${number}`, changed: false }];
	}
	return previous
		? findTextChanges(text, formatValue(previous.title))
		: [{ text, changed: false }];
});

/** Fields with a value, and those that lost the one they had before. */
const fields = computed(() =>
	props.entry.fields
		.map((field, index) => {
			const text = formatValue(field.value);
			const before = props.previous?.fields[index];
			const changed = before && formatValue(before.value) !== text;
			return { ...field, changed, shown: text !== "" || changed };
		})
		.filter((field) => field.shown),
);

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
				<template v-for="(part, index) in title" :key="index">
					<mark v-if="part.changed" class="rounded-sm bg-changed text-inherit">{{ part.text }}</mark>
					<template v-else>{{ part.text }}</template>
				</template>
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
		<EntryBadges
			:entry="entry"
			:links="links"
			:name="title.map((part) => part.text).join('')"
		/>
		<dl
			class="mt-3 grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-5 gap-y-2 text-sm"
		>
			<div
				v-for="field in fields"
				:key="field.column.id"
				class="min-w-0"
				:class="{ '-mx-1.5 -my-0.5 rounded-md bg-changed px-1.5 py-0.5': field.changed }"
			>
				<dt class="truncate text-xs text-muted" :title="field.column.id">
					{{ field.column.id }}
				</dt>
				<dd class="truncate">
					<FieldValue
						:column="field.column"
						:value="field.value"
						:control="control"
					/>
					<span v-if="field.changed" class="sr-only">(changed)</span>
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
