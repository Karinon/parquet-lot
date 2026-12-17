import type { RemoteFile } from "../duckdb/workerPrelude";

export interface Progress {
	loaded: number;
	/** Unknown if the server does not announce the size. */
	total: number | null;
}

/** Smaller files are downloaded as a whole: one request instead of dozens. */
const MIN_SIZE_FOR_PIECES = 10_000_000;

/**
 * Prepares a remote file for reading. Returns its description if it can be read
 * in pieces, or its complete content if it is small or the server only hands
 * out whole files.
 */
export async function openRemote(
	url: string,
	onProgress: (progress: Progress) => void,
	signal: AbortSignal,
): Promise<RemoteFile | Blob> {
	// Skip the browser's cache, so that size and version are up to date.
	const probe = await request(url, {
		signal,
		cache: "no-store",
		headers: { Range: "bytes=0-0" },
	}).catch((error) => {
		// Some servers allow plain requests from other websites, but not ranges.
		if (signal.aborted) throw error;
		return request(url, { signal });
	});
	if (probe.status !== 206) return download(probe, onProgress);

	const size = await findSize(url, probe, signal);
	if (size !== null && size >= MIN_SIZE_FOR_PIECES) {
		return { url, size, lastModified: probe.headers.get("Last-Modified") };
	}
	return download(await request(url, { signal }), onProgress);
}

async function request(url: string, init: RequestInit): Promise<Response> {
	let response: Response;
	try {
		response = await fetch(url, init);
	} catch (error) {
		if (init.signal?.aborted) throw error;
		throw new Error(
			"The file could not be downloaded. Check the address, and that the server allows access from other websites (CORS).",
		);
	}
	if (!response.ok) {
		throw new Error(
			`The server answered with status ${response.status} instead of the file.`,
		);
	}
	return response;
}

/** Total file size; servers may hide the header of the partial response. */
async function findSize(
	url: string,
	probe: Response,
	signal: AbortSignal,
): Promise<number | null> {
	const range = probe.headers.get("Content-Range")?.match(/\/(\d+)$/);
	if (range) return Number(range[1]);
	try {
		const head = await request(url, { method: "HEAD", signal });
		return Number(head.headers.get("Content-Length")) || null;
	} catch (error) {
		if (signal.aborted) throw error;
		return null;
	}
}

async function download(
	response: Response,
	onProgress: (progress: Progress) => void,
): Promise<Blob> {
	if (!response.body) return response.blob();
	const compressed = response.headers.has("Content-Encoding");
	const length = Number(response.headers.get("Content-Length"));
	const total = length > 0 && !compressed ? length : null;
	let loaded = 0;
	const counter = new TransformStream<Uint8Array, Uint8Array>({
		transform(chunk, controller) {
			loaded += chunk.byteLength;
			onProgress({ loaded, total });
			controller.enqueue(chunk);
		},
	});
	return new Response(response.body.pipeThrough(counter)).blob();
}

/** Last path segment of a URL, as a display name. */
export function fileNameFromUrl(url: string): string {
	const segment = new URL(url).pathname.split("/").pop();
	return segment ? decodeURIComponent(segment) : url;
}
