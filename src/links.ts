import { isNested, type Value } from "./dataset/values";
import { isWebUrl } from "./gridlook";

/** Resolves handles such as `21.14107/93886b05-…`. */
const HANDLE_RESOLVER = "https://hdl.handle.net/";

/** STAC links lead to other catalog pages, not to files. */
const NAVIGATION_COLUMNS = ["links"];

/**
 * Web addresses of the files of an entry: every `href` that leads to the web,
 * as in STAC assets and their alternates.
 */
export function findDownloadLinks(row: { [column: string]: Value }): string[] {
	const links = new Set<string>();
	const visit = (item: Value) => {
		if (!isNested(item)) return;
		for (const [key, child] of Object.entries(item)) {
			if (key === "href" && typeof child === "string" && isWebUrl(child)) {
				links.add(child);
			} else {
				visit(child);
			}
		}
	};
	for (const [column, value] of Object.entries(row)) {
		if (!NAVIGATION_COLUMNS.includes(column)) visit(value);
	}
	return [...links];
}

/**
 * Paths of the files of an entry that are stored as `file://` addresses in
 * `href` fields, such as the local copies in STAC assets.
 */
export function findLocalPaths(row: { [column: string]: Value }): string[] {
	const paths = new Set<string>();
	const visit = (item: Value) => {
		if (!isNested(item)) return;
		for (const [key, child] of Object.entries(item)) {
			if (key === "href" && typeof child === "string") {
				const path = localPath(child);
				if (path) paths.add(path);
			} else {
				visit(child);
			}
		}
	};
	for (const [column, value] of Object.entries(row)) {
		if (!NAVIGATION_COLUMNS.includes(column)) visit(value);
	}
	return [...paths];
}

/** The path of a `file://` address, or `null` for other texts. */
export function localPath(href: string): string | null {
	if (!/^file:\/\//i.test(href)) return null;
	try {
		return decodeURIComponent(new URL(href).pathname);
	} catch {
		return null;
	}
}

/**
 * Web address that resolves a persistent identifier, or `null` if it is not one.
 * Identifiers that are already web addresses point to their resolver themselves.
 */
export function pidLink(pid: string): string | null {
	const text = pid.trim();
	if (isWebUrl(text)) return text;
	const handle = text.replace(/^hdl:/i, "");
	return /^[\w.]+\/\S+$/.test(handle)
		? `${HANDLE_RESOLVER}${encodeURI(handle)}`
		: null;
}
