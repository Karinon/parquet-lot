import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import { embedBinary } from "./build/embedBinary.ts";
import { openFromDisk } from "./build/openFromDisk.ts";

export default defineConfig({
	// Relative URLs, so the build works from any folder or sub-path.
	base: "./",
	plugins: [vue(), tailwindcss(), embedBinary(), openFromDisk()],
	build: {
		target: "es2023",
		modulePreload: false,
		// Emit a CSS file; Vite would fold it into the classic script otherwise.
		cssCodeSplit: false,
		// The DuckDB engine is embedded on purpose (about 11 MB).
		chunkSizeWarningLimit: 15_000,
		reportCompressedSize: false,
		rolldownOptions: {
			output: { format: "iife" },
		},
	},
});
