import type {
	LocationQueryRaw,
	RouteLocationNormalizedLoaded,
	RouteLocationRaw,
} from "vue-router";

/** Where the data of a `browse` route comes from. */
export function sourceQuery(
	route: Pick<RouteLocationNormalizedLoaded, "query">,
): LocationQueryRaw {
	const { url, file } = route.query;
	return url === undefined ? { file } : { url };
}

/** Same for all routes that show the same file. */
export function sourceKey(
	route: Pick<RouteLocationNormalizedLoaded, "name" | "query">,
): string {
	return JSON.stringify([route.name, sourceQuery(route)]);
}

export function browseUrl(url: string): RouteLocationRaw {
	return { name: "browse", query: { url } };
}
