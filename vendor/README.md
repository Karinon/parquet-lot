# Vendored DuckDB extension

`parquet.duckdb_extension.wasm` is DuckDB's official, signed Parquet extension (MIT licence).
`duckdb-wasm` would otherwise download it from `extensions.duckdb.org` at runtime.

It must match the DuckDB version inside `@duckdb/duckdb-wasm`, which is therefore pinned in
`package.json`. When upgrading, look up the new version with `SELECT version()`, then:

```sh
V=v1.5.4
mkdir -p vendor/duckdb-$V
curl --compressed -o vendor/duckdb-$V/parquet.duckdb_extension.wasm \
  https://extensions.duckdb.org/$V/wasm_eh/parquet.duckdb_extension.wasm
curl -o vendor/duckdb-$V/LICENSE https://raw.githubusercontent.com/duckdb/duckdb/$V/LICENSE
```

and update the version in `src/duckdb/engine.ts`.
