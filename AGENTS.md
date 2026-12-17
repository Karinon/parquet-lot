# Guidelines for agents

## No legacy support

This project is not established, and nobody depends on how earlier versions behaved. When something
changes, change it everywhere and delete the old way:

- No code that keeps old links, parameters, formats or function signatures working.
- No deprecations, migrations or fallbacks to earlier behaviour.
- No comments or documentation about how things used to be.

This is about earlier versions of this project only. Handling the variety of GeoParquet files, servers
and browsers out there is not legacy support.
