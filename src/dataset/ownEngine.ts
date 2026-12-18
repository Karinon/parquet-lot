import {
	type AsyncDuckDBConnection,
	DuckDBDataProtocol,
} from "@duckdb/duckdb-wasm";
import { type Engine, startEngine } from "../duckdb/engine";
import type { RemoteFile } from "../duckdb/workerPrelude";
import { quoteText } from "./sql";

const SOURCE = "source.parquet";

/**
 * Runs work on a file in a DuckDB of its own: searching goes on meanwhile,
 * cancelling takes effect at once, and all the memory is freed at the end.
 */
export async function withOwnEngine<T>(
	file: Blob | RemoteFile,
	onTransfer: (bytes: number) => void,
	signal: AbortSignal,
	work: (
		engine: Engine,
		connection: AsyncDuckDBConnection,
		/** Quoted name of the file, for `read_parquet` and similar. */
		source: string,
	) => Promise<T>,
): Promise<T> {
	const engine = await startEngine();
	const aborted = new Promise<never>((_, reject) => {
		const abort = () => reject(signal.reason);
		if (signal.aborted) abort();
		else signal.addEventListener("abort", abort, { once: true });
	});
	engine.onTransfer = onTransfer;
	const run = async () => {
		const { db } = engine;
		if (file instanceof Blob) {
			const protocol = DuckDBDataProtocol.BROWSER_FILEREADER;
			await db.registerFileHandle(SOURCE, file, protocol, true);
		} else {
			engine.announceRemoteFile(file);
			const protocol = DuckDBDataProtocol.HTTP;
			await db.registerFileURL(SOURCE, file.url, protocol, false);
		}
		return work(engine, await db.connect(), quoteText(SOURCE));
	};
	try {
		return await Promise.race([run(), aborted]);
	} finally {
		engine.stop();
	}
}
