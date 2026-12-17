/** STAC catalog whose children are offered on the start screen. */
const CATALOG_URL = "https://s3.dkrz.cloud/bm1344/catalogs/catalog.json";
/** Title of the asset that holds a child's GeoParquet file. */
const ASSET_TITLE = "stac-geoparquet items";

export interface Catalog {
	title: string;
	datasets: CatalogDataset[];
}

export interface CatalogDataset {
	title: string;
	url: string;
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
			title: child.title ?? child.id,
			url: new URL(asset.href, url).href,
		}));
}

async function fetchStac(url: string): Promise<StacObject> {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${url}: status ${response.status}`);
	return response.json();
}
