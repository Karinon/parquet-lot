import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import type { Plugin } from "vite";

const SUFFIX = "?gzip-base64";

/**
 * `import data from "./file.wasm?gzip-base64"` embeds a binary file in the
 * JS bundle as a gzipped, base64-encoded string.
 */
export function embedBinary(): Plugin {
	return {
		name: "embed-binary",
		enforce: "pre",
		async resolveId(source, importer) {
			if (!source.endsWith(SUFFIX)) return null;
			const file = source.slice(0, -SUFFIX.length);
			const resolved = await this.resolve(file, importer, { skipSelf: true });
			return resolved ? `\0${resolved.id}${SUFFIX}` : null;
		},
		async load(id) {
			if (!id.startsWith("\0") || !id.endsWith(SUFFIX)) return null;
			const file = id.slice(1, -SUFFIX.length);
			this.addWatchFile(file);
			const data = gzipSync(await readFile(file), { level: 9 });
			return `export default "${data.toString("base64")}";`;
		},
	};
}
