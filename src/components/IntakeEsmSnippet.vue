<script setup lang="ts">
import { Check, Copy } from "@lucide/vue";
import { computed, ref } from "vue";
import { CATALOG_URL, INTAKE_ESM_ASSET, INTAKE_ESM_TABLE_ASSET } from "../catalog";
import type { Column } from "../dataset/columns";
import type { Selection } from "../dataset/selection";
import { pythonQuery, quotePython } from "../python";

const props = defineProps<{
	/** ID of the catalog child the file belongs to. */
	project: string;
	selection: Selection;
	columns: Column[];
}>();

const query = computed(() =>
	pythonQuery(props.selection.filters, props.columns),
);

/** Parts of the selection that the code does not apply. */
const omitted = computed(() => {
	const parts = [...query.value.omitted];
	if (props.selection.text) parts.unshift(`the text search “${props.selection.text}”`);
	return parts;
});

const code = computed(() => {
	const lines = query.value.lines;
	const dict =
		lines.length === 0
			? "query = {}"
			: `query = {\n${lines.map((line) => `    ${line}`).join("\n")}\n}`;
	return `import json

import duckdb
import fsspec
import intake
import pystac

PROJECT = ${quotePython(props.project)}

cat = pystac.Catalog.from_file(${quotePython(CATALOG_URL)})
coll = cat.get_child(PROJECT)
intake_json_uri = coll.assets[${quotePython(INTAKE_ESM_ASSET)}].href
intake_parquet_table_uri = coll.assets[${quotePython(INTAKE_ESM_TABLE_ASSET)}].href

${dict}

where = " AND ".join(f'"{k}" IN ({", ".join(map(repr, v))})' for k, v in query.items())

duckdb_subset = duckdb.read_parquet(intake_parquet_table_uri)
if where:
    duckdb_subset = duckdb_subset.filter(where)

col = intake.open_esm_datastore(
    obj=dict(
        esmcat=json.load(fsspec.open(intake_json_uri).open()),
        df=duckdb_subset.df(),
    )
)

ds = col.to_dataset_dict(
    xarray_combine_by_coords_kwargs=dict(compat="override", coords="minimal"),
    xarray_open_kwargs=dict(engine="netcdf4"),    #h5netcdf
)
`;
});

const copied = ref(false);
let copiedTimer: number | undefined;

async function copy() {
	await navigator.clipboard.writeText(code.value);
	copied.value = true;
	clearTimeout(copiedTimer);
	copiedTimer = window.setTimeout(() => {
		copied.value = false;
	}, 2000);
}
</script>

<template>
	<section
		aria-label="Python"
		class="grid gap-2 rounded-md border border-line bg-surface p-4 text-sm"
	>
		<p class="text-muted">
			Opens the files of the selected entries with intake-esm, using
			<code>pystac</code>, <code>duckdb</code>, <code>intake-esm</code> and
			<code>fsspec</code>. The query follows the filters you choose.
		</p>
		<p v-if="omitted.length > 0" class="text-muted">
			Not included: {{ omitted.join(", ") }}.
		</p>
		<div class="relative">
			<pre
				class="overflow-x-auto rounded-md border border-line bg-page px-3 py-2 font-mono text-xs leading-5"
			><code>{{ code }}</code></pre>
			<button
				type="button"
				class="button absolute top-1.5 right-1.5 px-2 py-1 text-xs"
				@click="copy"
			>
				<Check v-if="copied" /><Copy v-else />{{ copied ? "Copied" : "Copy" }}
			</button>
		</div>
	</section>
</template>
