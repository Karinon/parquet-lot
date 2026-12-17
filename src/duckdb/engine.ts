import { AsyncDuckDB, VoidLogger } from "@duckdb/duckdb-wasm";
import workerSource from "@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?raw";
import engineData from "@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?gzip-base64";
import parquetData from "../../vendor/duckdb-v1.5.4/parquet.duckdb_extension.wasm?gzip-base64";
import {
	EMBEDDED_WASM_URL,
	type PreludeMessage,
	type RemoteFile,
	workerPrelude,
} from "./workerPrelude";

/** End of the URL DuckDB requests the extension from; see vendor/README.md. */
const PARQUET_EXTENSION_PATH = "/v1.5.4/wasm_eh/parquet.duckdb_extension.wasm";

export interface Engine {
	db: AsyncDuckDB;
	/** Must be called before DuckDB opens the file's URL. */
	announceRemoteFile(file: RemoteFile): void;
	/** Called with the size of every piece downloaded from a remote file. */
	onTransfer: (bytes: number) => void;
	/** Ends the worker at once, whatever it is doing. */
	stop(): void;
}

let engine: Promise<Engine> | undefined;

/** Starts the shared DuckDB on first use, and returns the same one afterwards. */
export function getEngine(): Promise<Engine> {
	engine ??= startEngine().catch((error) => {
		engine = undefined;
		throw error;
	});
	return engine;
}

/** Starts another DuckDB in a worker of its own. */
export async function startEngine(): Promise<Engine> {
	const [engineBinary, parquetExtension] = await Promise.all([
		unpack(engineData),
		unpack(parquetData),
	]);

	const args = [EMBEDDED_WASM_URL, PARQUET_EXTENSION_PATH]
		.map((arg) => JSON.stringify(arg))
		.join(", ");
	const script = new Blob([`(${workerPrelude})(${args});\n`, workerSource], {
		type: "text/javascript",
	});
	const scriptUrl = URL.createObjectURL(script);
	const worker = new Worker(scriptUrl);
	const send = (message: PreludeMessage, transfer: Transferable[] = []) =>
		worker.postMessage(message, transfer);

	const transfers = new MessageChannel();
	send(
		{
			forPrelude: true,
			type: "start",
			engine: engineBinary,
			parquetExtension,
			transfers: transfers.port2,
		},
		[engineBinary, parquetExtension, transfers.port2],
	);

	const db = new AsyncDuckDB(new VoidLogger(), worker);
	await db.instantiate(EMBEDDED_WASM_URL);
	URL.revokeObjectURL(scriptUrl);
	await db.open({
		query: { castDecimalToDouble: true },
		// Read remote files in pieces, and never silently download all of them.
		filesystem: {
			reliableHeadRequests: true,
			allowFullHTTPReads: false,
			forceFullHTTPReads: false,
		},
	});

	const connection = await db.connect();
	await connection.query("LOAD parquet");
	// Never reach out to DuckDB's extension servers behind the user's back.
	await connection.query("SET GLOBAL autoinstall_known_extensions = false");
	await connection.query("SET GLOBAL autoload_known_extensions = false");
	await connection.close();

	const result: Engine = {
		db,
		announceRemoteFile: (file) =>
			send({ forPrelude: true, type: "remoteFile", file }),
		onTransfer: () => {},
		stop: () => worker.terminate(),
	};
	transfers.port1.onmessage = (event: MessageEvent<number>) =>
		result.onTransfer(event.data);
	return result;
}

async function unpack(base64: string): Promise<ArrayBuffer> {
	const compressed = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
	const stream = new Blob([compressed])
		.stream()
		.pipeThrough(new DecompressionStream("gzip"));
	return new Response(stream).arrayBuffer();
}
