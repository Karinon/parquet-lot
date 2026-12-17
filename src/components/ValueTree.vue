<script setup lang="ts">
import { computed } from "vue";
import { formatValue, isNested, type Value } from "../dataset/values";
import { gridlookLink, isWebUrl } from "../gridlook";
import GridlookLink from "./GridlookLink.vue";
import ValueBranch from "./ValueBranch.vue";

const props = defineProps<{ value: Value }>();

/** Lists of simple values fit on one line, unless they contain links. */
function isInline(value: Value): boolean {
	if (!isNested(value)) return true;
	if (Object.keys(value).length === 0) return true;
	return (
		Array.isArray(value) &&
		!value.some(
			(item) => isNested(item) || (value.length > 1 && isLink(item)),
		)
	);
}

function isLink(value: Value): boolean {
	return typeof value === "string" && isWebUrl(value);
}

const children = computed((): [string, Value][] => {
	const { value } = props;
	if (!isNested(value) || isInline(value)) return [];
	return Array.isArray(value)
		? value.map((item, index) => [String(index + 1), item])
		: Object.entries(value);
});

const text = computed(() =>
	isInline(props.value) && !isEmptyObject(props.value)
		? formatValue(props.value)
		: "",
);
const gridlook = computed(() => gridlookLink(text.value));

function isEmptyObject(value: Value): boolean {
	return isNested(value) && Object.keys(value).length === 0;
}
</script>

<template>
	<dl v-if="children.length > 0" class="grid gap-y-1">
		<template v-for="[key, child] in children" :key="key">
			<div
				v-if="isInline(child)"
				class="grid gap-x-4 sm:grid-cols-[12rem_minmax(0,1fr)]"
			>
				<dt class="break-words text-muted">{{ key }}</dt>
				<dd class="min-w-0 break-words"><ValueTree :value="child" /></dd>
			</div>
			<ValueBranch v-else :label="key" :value="child" />
		</template>
	</dl>
	<template v-else-if="isWebUrl(text)">
		<a
			:href="text"
			target="_blank"
			rel="noreferrer"
			class="mr-2 break-all text-accent underline"
			>{{ text }}</a
		>
		<GridlookLink v-if="gridlook" :href="gridlook" />
	</template>
	<span v-else-if="text === ''" class="text-muted">–</span>
	<span v-else>{{ text }}</span>
</template>
