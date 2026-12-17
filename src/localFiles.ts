import { shallowReactive } from "vue";
import type { Router } from "vue-router";

/**
 * Files chosen from disk, by name. URLs can only contain their name, so they
 * are kept here for going back and forward, until the page is reloaded.
 */
export const localFiles = shallowReactive(new Map<string, File>());

export function openLocalFile(router: Router, file: File) {
	localFiles.set(file.name, file);
	const { name, query } = router.currentRoute.value;
	// If the page is already waiting for this file, its selection is kept.
	if (name === "browse" && query.file === file.name) return;
	void router.push({ name: "browse", query: { file: file.name } });
}
