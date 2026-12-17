import { isNested, type Value } from "./dataset/values";

/** Viewer for Earth system model data; takes the data's URL after the `#`. */
const GRIDLOOK_URL = "https://gridlook.pages.dev/";

/** NetCDF files, Zarr stores, and groups inside Zarr stores. */
const DATA_PATH = /\.(nc|nc4|cdf|zarr|zarr\/[^.]*)$/i;

export function isWebUrl(text: string): boolean {
	return /^https?:\/\/\S+$/i.test(text);
}

/**
 * Link that shows the data at a URL in Gridlook, or `null` if Gridlook cannot
 * open it. That includes `file://` URLs, which websites have no access to.
 */
export function gridlookLink(text: string): string | null {
	if (!isWebUrl(text)) return null;
	const [path = ""] = text.split(/[?#]/);
	return DATA_PATH.test(path) ? `${GRIDLOOK_URL}#${text}` : null;
}

export interface DataLink {
	/** File name, or the path inside a Zarr store starting with its name. */
	name: string;
	url: string;
	href: string;
}

/** All different Gridlook links inside a value, however deeply nested. */
export function findDataLinks(value: Value): DataLink[] {
	const links = new Map<string, DataLink>();
	const visit = (item: Value) => {
		if (typeof item === "string") {
			const href = gridlookLink(item);
			if (href) links.set(href, { name: dataName(item), url: item, href });
		} else if (isNested(item)) {
			for (const child of Object.values(item)) visit(child);
		}
	};
	visit(value);
	return [...links.values()];
}

function dataName(url: string): string {
	const path = (url.split(/[?#]/)[0] ?? "").replace(/\/$/, "");
	const [name = path] = /[^/]+(\.zarr\/.*)?$/i.exec(path) ?? [];
	return name;
}
