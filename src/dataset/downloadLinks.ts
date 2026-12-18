import type { RemoteFile } from "../duckdb/workerPrelude";
import { findDownloadLinks } from "../links";
import { withOwnEngine } from "./ownEngine";
import { quoteIdentifier, whereClause } from "./sql";
import { toValue } from "./values";

/**
 * Collects the download links of all rows that meet all conditions, in the
 * order of the file and each only once. Rows are read in batches, so only the
 * links are kept in memory.
 */
export function collectDownloadLinks(
	file: Blob | RemoteFile,
	linkColumns: string[],
	conditions: string[],
	onTransfer: (bytes: number) => void,
	signal: AbortSignal,
): Promise<string[]> {
	return withOwnEngine(
		file,
		onTransfer,
		signal,
		async (_, connection, source) => {
			const columns = linkColumns.map(quoteIdentifier).join(", ");
			const reader = await connection.send(
				`SELECT ${columns} FROM read_parquet(${source}) ${whereClause(conditions)}`,
			);
			const links = new Set<string>();
			for await (const batch of reader) {
				const { fields } = batch.schema;
				for (const row of batch) {
					const values = Object.fromEntries(
						fields.map((field) => [
							field.name,
							toValue(row?.[field.name], field.type),
						]),
					);
					for (const link of findDownloadLinks(values)) links.add(link);
				}
			}
			return [...links];
		},
	);
}
