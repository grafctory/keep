---
title: SQL/JSON Connector Backends
summary: Which engines @grafctory/keep-sqljson runs on unchanged, which have to be checked, and what tests them
description: |
  Backend notes for the document-storage connector tracked as grafctory/keep#31: the engines that work as they
  stand, the ones a test run has to settle, and the in-process oracle the edit loop reaches for first.
---

# Compatible Backends

PostgreSQL is where the connector is built, costed and verified, so anything running that query engine works
unchanged: Cloud SQL, RDS, Supabase, Neon, Timescale, Citus and a self-hosted instance, along with AlloyDB and
Aurora, which replace the storage underneath rather than the engine but keep every construct the connector emits.

Engines implementing SQL/JSON elsewhere are candidates rather than targets. Oracle, MySQL and SQL Server each cover
part of the standard, so what any of them costs to support is a question a conformance run answers and these notes
do not, which is the same answer every candidate below gets and for exactly the same reason.

Backends that only speak the PostgreSQL wire protocol have to be checked too. CockroachDB, YugabyteDB and Spanner's
PostgreSQL dialect diverge precisely where the [reliances](index.md#what-the-connector-relies-on) are most demanding:
inverted indexes over JSON, expression indexes, text search and logical decoding. Text search is the sharpest edge. A
word-step filter rests on `to_tsvector` and `to_tsquery`, its accent folding rests on `unaccent`, and a
reimplementation of PostgreSQL has no way of supplying an extension written against the real engine, nor any
obligation to tokenize a string the way the real one does, which a conformance run catches and a datasheet does not.

Settle each candidate by running `keep-suite` against it. Support is then a test result rather than a reading of
somebody's compatibility page, and it can be claimed per backend instead of claimed for a whole family at once.

# Test Oracle

PGlite runs PostgreSQL as a WebAssembly build inside the test process, so the suite reaches the real query engine
with no container to start, no daemon to wait for and no port to claim. It carries `unaccent` and `pg_trgm` in its
main package, which keeps word-step search, accent folding and the index experiments that follow them inside the
edit loop rather than behind a container start that each run pays for before the first assertion.

Two checks stay outside it. PGlite holds a single exclusive connection, so nothing concurrent runs there, and it
documents no logical decoding, so mutation events have no counterpart in it. Both belong to a container running a
real instance, which the suite needs anyway for the cross-backend verification above, so the split costs nothing
beyond deciding which of the two blocks each test belongs in, a question its subject already answers.

Pin the embedded server version rather than assume it. PGlite carries whatever PostgreSQL build its release was cut
against, which moves on its own schedule and need not match the deployment target, so a passing oracle run is
evidence about that build and not yet about the instance the deployment runs on.
