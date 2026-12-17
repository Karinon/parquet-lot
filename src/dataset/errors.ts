/** Whether reading a piece of a remote file failed. */
export function isDownloadError(error: unknown): boolean {
	return String(error).includes("Range request for");
}

/** Whether a query failed only because it was cancelled. */
export function isCancellation(error: unknown): boolean {
	return String(error).includes("query was canceled");
}

/** Turns an error into a message that tells people what to do about it. */
export function explainError(error: unknown): string {
	const message = error instanceof Error ? error.message : String(error);
	if (message.includes("has changed on the server")) {
		return "The file has changed on the server since you opened it. Reload the page to continue.";
	}
	if (isDownloadError(error)) {
		return "Part of the file could not be downloaded. Check your connection, then try again.";
	}
	if (/out of memory|allocation failure/i.test(message)) {
		return "This needs more memory than the browser allows. Narrow down the selection, then try again.";
	}
	return message;
}
