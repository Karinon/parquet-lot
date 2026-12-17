<script setup lang="ts">
import {
	CalendarDays,
	Hash,
	type LucideIcon,
	Tag,
	Tags,
	ToggleLeft,
} from "@lucide/vue";
import type { ColumnKind } from "../dataset/columns";

/** Shows at a glance what kind of values a column has. */
defineProps<{ kind: ColumnKind }>();

const ICONS: Record<ColumnKind, LucideIcon> = {
	text: Tag,
	list: Tags,
	boolean: ToggleLeft,
	integer: Hash,
	number: Hash,
	date: CalendarDays,
	timestamp: CalendarDays,
	timestamptz: CalendarDays,
};
</script>

<template>
	<component :is="ICONS[kind]" class="shrink-0 text-muted" />
</template>
