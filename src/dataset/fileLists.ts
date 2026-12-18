import type { RemoteFile } from "../duckdb/workerPrelude";
import { findDownloadLinks, findLocalPaths } from "../links";
import { withOwnEngine } from "./ownEngine";
import { quoteIdentifier, whereClause } from "./sql";
import { toValue, type Value } from "./values";

/** Web addresses to download the files, or their paths on the file system. */
export type FileListKind = "links" | "paths";

const FINDERS: Record<
	FileListKind,
	(row: { [column: string]: Value }) => string[]
> = {
	links: findDownloadLinks,
	paths: findLocalPaths,
};

/**
 * Collects the links or paths of the files of all rows that meet all
 * conditions, in the order of the file and each only once. Rows are read in
 * batches, so only the list is kept in memory.
 */
export function collectFileList(
	kind: FileListKind,
	file: Blob | RemoteFile,
	columns: string[],
	conditions: string[],
	onTransfer: (bytes: number) => void,
	signal: AbortSignal,
): Promise<string[]> {
	const find = FINDERS[kind];
	return withOwnEngine(
		file,
		onTransfer,
		signal,
		async (_, connection, source) => {
			const reader = await connection.send(
				`SELECT ${columns.map(quoteIdentifier).join(", ")} FROM read_parquet(${source}) ${whereClause(conditions)}`,
			);
			const items = new Set<string>();
			for await (const batch of reader) {
				const { fields } = batch.schema;
				for (const row of batch) {
					const values = Object.fromEntries(
						fields.map((field) => [
							field.name,
							toValue(row?.[field.name], field.type),
						]),
					);
					for (const item of find(values)) items.add(item);
				}
			}
			return [...items];
		},
	);
}
