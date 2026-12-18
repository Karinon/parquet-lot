/** STAC catalog whose children are offered on the start screen. */
export const CATALOG_URL = "https://s3.dkrz.cloud/bm1344/catalogs/catalog.json";
/** Title of the asset that holds a child's GeoParquet file. */
const ASSET_TITLE = "stac-geoparquet items";
/** Key of the asset that holds a child's intake-esm catalog. */
export const INTAKE_ESM_ASSET = "intake-esm";
/** Key of the asset that holds a child's intake-esm table, one row per file. */
export const INTAKE_ESM_TABLE_ASSET = "intake-esm-parquet";

export interface Catalog {
	title: string;
	datasets: CatalogDataset[];
}

export interface CatalogDataset {
	/** ID of the child that offers the dataset. */
	id: string;
	title: string;
	url: string;
	/** Whether the child also offers an intake-esm catalog and table. */
	intakeEsm: boolean;
}

/** The parts of STAC catalogs and collections that are used here. */
interface StacObject {
	id: string;
	title?: string;
	links?: { rel: string; href: string }[];
	assets?: Record<string, { href: string; title?: string }>;
}

let catalog: Promise<Catalog> | undefined;

/** Loads the catalog once; after a failure, the next call tries again. */
export function getCatalog(): Promise<Catalog> {
	catalog ??= loadCatalog().catch((error) => {
		catalog = undefined;
		throw error;
	});
	return catalog;
}

/** The dataset of the catalog at a web address, if there is one. */
export async function findCatalogDataset(
	url: string,
): Promise<CatalogDataset | undefined> {
	const { datasets } = await getCatalog();
	return datasets.find((dataset) => dataset.url === url);
}

async function loadCatalog(): Promise<Catalog> {
	const root = await fetchStac(CATALOG_URL);
	const children = (root.links ?? [])
		.filter((link) => link.rel === "child")
		.map((link) => loadDatasets(new URL(link.href, CATALOG_URL).href));

	// One broken child should not hide the others.
	const results = await Promise.allSettled(children);
	const datasets = results.flatMap((result) =>
		result.status === "fulfilled" ? result.value : [],
	);
	if (datasets.length === 0) throw new Error("The catalog has no datasets.");
	return { title: root.title ?? root.id, datasets };
}

async function loadDatasets(url: string): Promise<CatalogDataset[]> {
	const child = await fetchStac(url);
	return Object.values(child.assets ?? {})
		.filter((asset) => asset.title === ASSET_TITLE)
		.map((asset) => ({
			id: child.id,
			title: child.title ?? child.id,
			url: new URL(asset.href, url).href,
			intakeEsm: [INTAKE_ESM_ASSET, INTAKE_ESM_TABLE_ASSET].every(
				(key) => key in (child.assets ?? {}),
			),
		}));
}

async function fetchStac(url: string): Promise<StacObject> {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${url}: status ${response.status}`);
	return response.json();
}
