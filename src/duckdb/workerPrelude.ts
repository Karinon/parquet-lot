/** Placeholder URL the worker "downloads" the DuckDB engine from. */
export const EMBEDDED_WASM_URL = "https://embedded.invalid/duckdb.wasm";

export interface RemoteFile {
	url: string;
	size: number;
	/** Identifies the version of the file, if the server provides it. */
	lastModified: string | null;
}

/** Messages to the prelude; DuckDB's own worker script never sees them. */
export type PreludeMessage = { forPrelude: true } & (
	| {
			type: "start";
			engine: ArrayBuffer;
			parquetExtension: ArrayBuffer;
			/** Receives the number of bytes of every downloaded piece. */
			transfers: MessagePort;
	  }
	| { type: "remoteFile"; file: RemoteFile }
);

/**
 * Runs inside the DuckDB worker, before DuckDB's own worker script, and takes
 * control of its HTTP requests:
 *
 * - The WASM engine and the Parquet extension are embedded in our JS bundle, so
 *   requests for them are answered from memory.
 * - Remote files are read in pieces. Each piece is checked to come from the same
 *   version of the file, and reported so that the page can show the progress.
 *
 * The function is stringified into the worker source, so it must be
 * self-contained: no imports and no references to the module scope.
 */
export function workerPrelude(engineUrl: string, parquetPath: string): void {
	let receiveEngine: (engine: ArrayBuffer) => void;
	const receivedEngine = new Promise<ArrayBuffer>((resolve) => {
		receiveEngine = resolve;
	});
	let parquetExtension: ArrayBuffer | undefined;
	let transfers: MessagePort | undefined;
	const remoteFiles = new Map<string, RemoteFile>();

	self.addEventListener("message", (event: MessageEvent<PreludeMessage>) => {
		const message = event.data;
		if (!message?.forPrelude) return;
		event.stopImmediatePropagation();
		if (message.type === "start") {
			parquetExtension = message.parquetExtension;
			transfers = message.transfers;
			receiveEngine(message.engine);
		} else {
			remoteFiles.set(message.file.url, message.file);
		}
	});

	const originalFetch = self.fetch.bind(self);
	self.fetch = async (input, init) => {
		const url = input instanceof Request ? input.url : String(input);
		if (url !== engineUrl) return originalFetch(input, init);
		return new Response(await receivedEngine, {
			headers: { "Content-Type": "application/wasm" },
		});
	};

	interface LocalAnswer {
		status: number;
		headers: Record<string, string | null>;
		body?: ArrayBuffer;
	}

	const OriginalXhr = self.XMLHttpRequest;
	self.XMLHttpRequest = class extends OriginalXhr {
		private answer: LocalAnswer | undefined;
		private file: RemoteFile | undefined;

		override open(method: string, url: string | URL, async = true): void {
			this.file = remoteFiles.get(String(url));
			this.answer = undefined;
			if (String(url).endsWith(parquetPath)) {
				this.answer = { status: 200, headers: {}, body: parquetExtension };
			} else if (this.file && method === "HEAD") {
				// Already known, and servers answer this request inconsistently.
				this.answer = {
					status: 206,
					headers: {
						"content-length": String(this.file.size),
						"last-modified": this.file.lastModified,
					},
				};
			} else {
				super.open(method, url, async);
			}
		}

		override setRequestHeader(name: string, value: string): void {
			if (!this.answer) super.setRequestHeader(name, value);
		}

		override send(body?: XMLHttpRequestBodyInit | null): void {
			if (this.answer) return;
			super.send(body);
			if (!this.file) return;
			const lastModified = super.getResponseHeader("Last-Modified");
			if (
				this.file.lastModified &&
				lastModified &&
				lastModified !== this.file.lastModified
			) {
				throw new Error("The file has changed on the server.");
			}
			transfers?.postMessage(super.response?.byteLength ?? 0);
		}

		override getResponseHeader(name: string): string | null {
			return this.answer
				? (this.answer.headers[name.toLowerCase()] ?? null)
				: super.getResponseHeader(name);
		}

		override get status(): number {
			return this.answer ? this.answer.status : super.status;
		}

		override get response(): unknown {
			return this.answer ? this.answer.body : super.response;
		}
	};
}
