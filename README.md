# Parquet Lot

[![CI](https://github.com/Karinon/parquet-lot/actions/workflows/ci.yml/badge.svg)](https://github.com/Karinon/parquet-lot/actions/workflows/ci.yml)

**Try it: <https://karinon.github.io/parquet-lot/>**

Opens GeoParquet files in the web browser and presents their entries as a faceted search.
There is no server: [DuckDB-WASM](https://duckdb.org/docs/stable/clients/wasm/overview) runs all queries in the browser.

## Use

Run `npm install` and `npm run build`, then either open `dist/index.html` directly or upload `dist/` to any static web space.
The result is one HTML, one JS and one CSS file. The DuckDB engine is embedded in the JS file,
which makes it about 13 MB.

The start screen offers the datasets of the [DKRZ STAC catalog](https://s3.dkrz.cloud/bm1344/catalogs/catalog.json).
It lists the asset titled "stac-geoparquet items" of every child, and is read anew each time the page
is loaded. The address and the asset title are set at the top of `src/catalog.ts`.

You can also open your own file by choosing it, dropping it on the page, or entering its web address.
A remote file can be linked to:

```
index.html#/browse?url=https://s3.dkrz.cloud/bm1344/catalogs/dkrz_cmip6_disk.stac.parquet
```

The server must allow access from other websites (CORS).

### Large remote files

Remote files from 10 MB on are read in pieces with HTTP range requests, so only the columns and rows
that are needed get downloaded. The page shows how much that is. Smaller files, and files on servers
without range support, are downloaded completely.

- Opening a file reads its footer, the first rows and the columns of the open facets.
- Facets that would load a lot start closed and show the size of their column.
- Text search has to read all text columns. If that is a lot, it only starts on Enter.
- Changing a filter or closing a facet cancels queries that are no longer needed.
- If the file changes on the server while it is open, the page asks to open it again.

## Links

The address of the page contains the whole selection, so it can be bookmarked and shared, and the
browser's back and forward buttons work.

| Parameter    | Meaning                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------- |
| `url`        | Web address of the file                                                                       |
| `file`       | Name of a local file; it has to be chosen again after a reload                                |
| `q`          | Text search                                                                                   |
| `f.<column>` | Filter. Choices repeat the parameter; without `=`, it means "no value". Ranges are `min..max` |
| `sort`       | Column to sort by, with a leading `-` for descending order                                    |
| `page`       | Page of the results                                                                           |
| `changes`    | Present if changes from the row above are highlighted                                         |

Routes are behind the `#`, so static web spaces need no special configuration.

## How columns become facets

| Column                                                                                       | Facet                                     |
| -------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Text, booleans, lists, whole numbers spanning at most 12 values                              | Choices with counts                       |
| Other numbers, dates and timestamps (UTC)                                                    | Range                                     |
| Structs                                                                                      | One facet per field, e.g. `names.primary` |
| Same value in every row, or mostly unique text such as IDs (judged by the first 10,000 rows) | None; shown in the details                |
| Geometry, bounding boxes, maps, lists of structs                                             | None; shown in the details                |

Choices within a facet are combined with OR, different facets with AND.
The thresholds are at the top of `src/dataset/profile.ts`.

## Export

"Export" writes the selected entries, with all their columns, to a new Parquet file in the order of the
original. GeoParquet and other metadata are kept, except for the extent of all geometries, which no
longer applies.

The file is put together in the browser's memory, in a separate worker so that searching goes on. DuckDB
needs several times the size of the file for that, and fails from about 750 MB on. The limit is therefore
an estimated 250 MB; see `MAX_EXPORT_SIZE` in `src/dataset/export.ts`. For a remote file, the pieces
containing the selected entries have to be downloaded, which can be most of it if they are scattered.

## Gridlook

Web addresses of NetCDF files (`.nc`, `.nc4`, `.cdf`) and Zarr stores (`.zarr`) get a button that opens
them in [Gridlook](https://gridlook.pages.dev/). `file://` addresses get none, because websites cannot
open them. The rules are in `src/gridlook.ts`.

Entries with fewer than 10 such addresses show the buttons right away; the others show how many there
are. What the file names of an entry have in common is shown once, and the buttons only show the rest.
In the details, a button also appears on a closed branch that contains exactly one address. The
addresses are only loaded for the entries on screen, and only from columns that can contain any
according to the statistics in the file's footer.

## Develop

| Command                           | Purpose                         |
| --------------------------------- | ------------------------------- |
| `npm install`                     | Install dependencies            |
| `npm run dev`                     | Start the development server    |
| `npm run build`                   | Type-check and build to `dist/` |
| `npm run lint` / `npm run format` | Check / fix with Biome          |

Every push and pull request is linted and built on GitHub. Pushes to `main` are then published to
GitHub Pages.

See `vendor/README.md` before upgrading `@duckdb/duckdb-wasm`.

## License

[MIT](LICENSE). The Parquet extension in `vendor/` belongs to DuckDB and has its own
[MIT license](vendor/duckdb-v1.5.4/LICENSE).
