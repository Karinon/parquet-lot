import { shallowRef, watch } from "vue";
import { type RouteLocationRaw, useRoute, useRouter } from "vue-router";
import { sourceKey, sourceQuery } from "../locations";
import type { Column } from "./columns";
import type { Filter } from "./filters";
import { parseSelection, type Selection, selectionToQuery } from "./selection";

/** The selection in the current URL, and the means to change it. */
export function useSelection(columns: Column[]) {
	const route = useRoute();
	const router = useRouter();
	const source = sourceKey(route);
	const selection = shallowRef(parseSelection(route.query, columns));

	watch(
		() => route.query,
		(query) => {
			// On the way to another page, this one keeps its selection.
			if (sourceKey(route) === source) {
				selection.value = parseSelection(query, columns);
			}
		},
	);

	/** Location with a changed selection; starts over on the first page. */
	function locate(change: Partial<Selection>): RouteLocationRaw {
		return {
			name: "browse",
			query: {
				...sourceQuery(route),
				...selectionToQuery({ ...selection.value, page: 1, ...change }),
			},
		};
	}

	function locateFilter(column: Column, filter: Filter): RouteLocationRaw {
		return locate({
			filters: { ...selection.value.filters, [column.id]: filter },
		});
	}

	return {
		selection,
		locate,
		locateFilter,
		/** Adds a step to the browser history, or replaces the current one. */
		select(change: Partial<Selection>, options = { replace: false }) {
			const location = locate(change);
			void (options.replace ? router.replace(location) : router.push(location));
		},
		setFilter(column: Column, filter: Filter) {
			void router.push(locateFilter(column, filter));
		},
	};
}

export type SelectionControl = ReturnType<typeof useSelection>;
