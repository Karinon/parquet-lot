import type { Plugin } from "vite";

/**
 * Browsers refuse to load ES modules and `crossorigin` assets from `file://`.
 * The bundle is a classic script anyway, so drop both attributes. That lets
 * people open `dist/index.html` directly, without any web server.
 */
export function openFromDisk(): Plugin {
	return {
		name: "open-from-disk",
		apply: "build",
		transformIndexHtml: {
			order: "post",
			handler: (html) =>
				html
					.replace('<script type="module" crossorigin', "<script defer")
					.replace(
						'<link rel="stylesheet" crossorigin',
						'<link rel="stylesheet"',
					),
		},
	};
}
