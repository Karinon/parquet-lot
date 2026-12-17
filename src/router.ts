import { createRouter, createWebHashHistory } from "vue-router";
import { sourceKey } from "./locations";
import DatasetView from "./views/DatasetView.vue";
import StartView from "./views/StartView.vue";

/**
 * Routes live behind the `#`, because that works without any configuration on
 * static web spaces, and when the page is opened directly from disk.
 */
export const router = createRouter({
	history: createWebHashHistory(),
	routes: [
		{ path: "/", name: "start", component: StartView },
		{ path: "/browse", name: "browse", component: DatasetView },
		{ path: "/:unknown(.*)*", redirect: "/" },
	],
	scrollBehavior(to, from, savedPosition) {
		if (savedPosition) return savedPosition;
		const samePage =
			sourceKey(to) === sourceKey(from) && to.query.page === from.query.page;
		return samePage ? false : { top: 0 };
	},
});
