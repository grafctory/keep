# References

- [Design notes](../design/index.md) - the case for the connector and what it promises, tracking
	[grafctory/keep#31](https://github.com/grafctory/keep/issues/31)
- [Layout notes](../design/layout.md) - the table, where references live, localised text and nested resources
- [Backend notes](../design/backends.md) - the engines cleared to run it and the oracle the test suite reaches first
- [Implementation notes](../design/implementation.md) - what ports from `keep-sparql` and what is still unsettled
- [Hosting notes](../design/hosting.md) - what a deployment costs and how stores share an instance
- [Pass contract](../../keep-sparql/src/index.md) - the layers, the spine, the schema rule and the clause structure of
	every pass, carried over unchanged from the SPARQL connector
- [PostgreSQL JSON functions](https://www.postgresql.org/docs/current/functions-json.html) - `jsonb` extraction,
	containment and construction
- [PostgreSQL text search](https://www.postgresql.org/docs/current/textsearch.html) - `to_tsvector`, `to_tsquery` and
	the configurations behind word-step matching
- [PostgreSQL unaccent](https://www.postgresql.org/docs/current/unaccent.html) - accent folding, and the two-argument
	form that stays immutable and so indexable
- [PGlite](https://pglite.dev/docs/) - the WebAssembly PostgreSQL build the test oracle runs on

# Design Principles

- **Feature set, not a single product**: this connector targets engines offering document storage with `jsonb`
	operators, text search, window functions and expression indexes. PostgreSQL is the first of them, and any other
	engine covering the same set is a candidate; portable SQL across engines that do not is the business of #1.
- **Documents stay whole**: a resource is written and read back as a single `jsonb` row. Nothing is decomposed into
	shadow columns, and nothing a shape change touches may require DDL.
- **No DDL privilege**: the connector asks for a connection string and nothing else. It never creates indexes,
	extensions or columns on its own, and every query it builds MUST answer correctly on an instance that has none
	beyond the primary key.
- **Extensions are optional**: `unaccent` sharpens text search where it is installed, and its absence degrades the
	match rather than failing the query.

# Testing

- Features in this package are tested through the shared `@grafctory/keep-suite` harness, as in `keep-sparql`:
	the conformance suite is defined inline in `src/index.test.ts` and run against each backend block

- **Quick interim oracle**: PGlite (`@electric-sql/pglite`) runs PostgreSQL in-process as WebAssembly and is the fast
	oracle for iterating on a change. Use it to check every edit before moving on; the container block is for final
	verification, not the edit loop

- **What the oracle cannot settle**: PGlite holds a single exclusive connection and documents no logical decoding, so
	transaction isolation under concurrent writers and mutation events MUST be exercised against a containerised
	instance. Its embedded server version is pinned by the installed package and need not match the deployment target

- Unit tests per layer pin what the oracle cannot see: schema (the column list per discriminator), decode (decoding
	from row tuples, holes included), encode (query-size invariants) and driver wiring
