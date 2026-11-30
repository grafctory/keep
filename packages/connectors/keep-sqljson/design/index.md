---
title: SQL/JSON Connector Design
summary: Why @grafctory/keep-sqljson stores resources as documents and what that buys a deployment
description: |
  Design notes for the SQL/JSON document connector tracked as grafctory/keep#31: where it sits beside the relational
  connector, what it relies on, how it absorbs a shape change, and how it compares with a triplestore.
---

# Scope

SQL/JSON:2023, the JSON half of the SQL standard, introduced by SQL:2016 and extended by SQL:2023 with the JSON
data type. The connector emits that language, so what separates it from the relational connector of #1 is which
half of one standard each speaks, rather than which product either one happens to talk to.

PostgreSQL is the initial target, and the only one these notes cost, measure or verify against. It implements the
standard functions alongside operators of its own, so Cloud SQL, AlloyDB and a self-hosted instance are the same
target, and choosing among them is a deployment decision taken later. Any other engine covering the same constructs
is a candidate, cleared by a conformance run as [backends](backends.md) describes.

A connector translates a retrieval template into a backend query. It does not evaluate one. The engine executes every
QEST construct itself, and it accepts a new shape without DDL and an unforeseen filter and sort combination without a
predeclared index, which is the whole of what a connector needs from the engine underneath it.

These notes make the case for the connector and state what it promises. The [storage layout](layout.md) settles what
a store actually writes, [backends](backends.md) records which engines are cleared and what tests them,
[implementation](implementation.md) covers the port from the SPARQL connector, and [hosting](hosting.md) prices a
deployment at the size these notes assume throughout, which is the size the connector is built to serve.

# Entry Tier

This connector stores each resource as a document, and it is one of two SQL connectors rather than a rival to the
other. The table-based connector explored in issue #1 derives a relational schema from the shape instead: typed
columns for single-valued properties, child tables for multi-valued and localised ones, joined-table inheritance
over a shared entity. Both sit behind the same `Store` contract, so moving between them costs a configuration
change and a data migration, and never any rewriting of the application sitting above the store.

|                     | documents                    | tables, #1                                  |
|---------------------|------------------------------|---------------------------------------------|
| setup               | a connection string          | generated DDL, a migration per shape change |
| engines             | PostgreSQL, then SQL/JSON    | PostgreSQL, MySQL, SQL Server               |
| resource read       | one row                      | a join per level and per multi-valued field |
| faceted aggregation | wants the facet path indexed | reads one narrow column                     |
| partial update      | rewrites the whole document  | touches one column                          |
| referential integ.  | enforced by the connector    | enforced by the database                    |
| outside tools       | opaque                       | readable by the customer's own reporting    |

Faceting is the one operation the document layout starts behind on, and it climbs back in steps. An expression
index over the facet path stores the extracted value, so a grouping over that path is answered from the index alone,
without reading or decompressing a single document. Where aggregation later becomes the dominant workload, promoting
the path to a stored generated column opens columnar storage to it, at the price of a table rewrite and of a
connector that has started managing columns again. Anything needing a step beyond those two has arrived at the
relational connector by another road, and the honest advice at that point is to take it rather than improvise.

The document connector is the entry tier, and its promise concerns every moment after the first: no DDL on a shape
change, no migration step and no downtime, whatever the shapes do afterwards. The one table a store occupies is
created once, as the [bootstrap](layout.md#bootstrap) section explains, and nothing alters it again. That promise is
the connector's whole identity, and the moment it grows a migration tool it has become the other connector with
extra steps. Keeping the primary key the only mandatory index belongs to the same discipline, as does leaving
`unaccent` optional rather than required, so that an instance carrying neither still answers every query the
connector builds, more slowly or less sharply than a tuned one but never wrongly and never with an error.

The partial-update row is the one that could still move. Today a write rewrites the whole document, which costs
nothing at the size this targets, but partial resource updates through the store client (#20) would let the
relational layout touch a single column where this one re-indexes everything the document carries. Watch that row
rather than the others, since it is the only one a feature landing elsewhere can turn against this connector.

Two things move a deployment up a tier, and both are known on the day a customer is sized: reporting tools that
have to read the data directly, and an estate standardised on MySQL or SQL Server. Plan quality is not a third,
since an expression index gives `ANALYZE` something to gather statistics on and `CREATE STATISTICS` covers
correlated paths without one, which leaves it demand-driven index work like any other.

# What the Connector Relies On

- **Storage**: a resource held whole in one JSON column, written and read back in a single row
- **Path extraction**: the SQL/JSON path language, through `json_value` and `json_query` or an engine's own operators
- **Property paths**: self-joins on the reference key, to any depth the template asks for
- **Transform pipes**: SQL functions over extracted values, with no shadow columns to maintain
- **Word-step search**: `to_tsvector` and `to_tsquery` for prefix matching, `unaccent` for accent folding where present
- **Computed projections**: `GROUP BY`, which covers faceted retrieval without a second query engine
- **Union-typed sort keys**: a JSON type test, `jsonb_typeof` on PostgreSQL, for the rank the total ordering needs
- **Ad-hoc indexing**: inverted and expression indexes, so no shape declares its indexes ahead of the queries it serves
- **Transactions**: read-committed by default, serializable on request
- **Mutation events**: logical decoding, available on managed offerings as well as self-hosted instances

Text search and mutation events are the two that leave the standard behind, since SQL/JSON covers neither, and both
are therefore settled per engine rather than once. The first target spells them `to_tsvector` and logical decoding.

# Dynamic Shapes

Shapes change at runtime without touching the database. The table layout is fixed and a shape lives inside the `jsonb`
body, so revising one needs no `ALTER TABLE`, no migration and no downtime, and no privilege the connector did not
already need to write a row. That much is as schemaless as anything a document store offers.

Indexes are the part that lags, and they lag in speed rather than in correctness. A query that filters or sorts on a
property introduced an hour ago returns the right answer immediately, because PostgreSQL falls back to a scan when no
index covers the predicate. One GIN index over the body serves containment and key-existence for every property at
once, while range predicates, ordering and text search each want an index on the specific path they touch.

Add those as measurements ask for them rather than in advance. `CREATE INDEX CONCURRENTLY` takes no write lock, so
an index lands on a live instance without an outage, and on a few gigabytes it builds in minutes, while
`pg_stat_statements` names the queries actually worth the disk and the write throughput an index costs. At the
scale this connector targets a scan across a cached few gigabytes runs in tens of milliseconds, so a deployment of
that size may never call for its first expression index, and nothing is lost by waiting to find out.

Leave the choice to a person. Which index earns its place follows from the whole query mix rather than from the query
in hand, which is precisely the judgement a connector creating indexes on its own would not be in a position to make.

# Against a Triplestore

Keep already reaches RDF stores through `keep-sparql`, so this compares two backends behind one API rather than two
products. QEST retrieval is resource-shaped, a row store holds a resource whole, and a triplestore decomposes it
and rejoins it on every read. Almost every row of the table below follows from that one difference.

| Operation                     | PostgreSQL | against a triplestore                               |
|-------------------------------|------------|-----------------------------------------------------|
| resource lookup               | ahead      | one row against a subject's triples reassembled     |
| collection filter, sort, page | well ahead | fifty row fetches against a thousand triple lookups |
| bounded property paths        | parity     | a self-join per hop against a pattern per hop       |
| transitive paths              | behind     | a recursive walk against a closure operator         |
| faceted aggregation           | ahead      | a hash aggregate rather than a join then grouping   |
| word-step search              | ahead      | a `tsvector` index against a connector to wire up   |
| writes                        | ahead      | one row updated against triples reindexed           |

Treat the transitive row as a noted limit rather than a risk. What drives the feature is a concept scheme walked
upwards or downwards, rarely as deep as ten levels and narrow in fan-out, where every level costs one index lookup.
Deep closure over dense reachability graphs is a different workload, and not one a retrieval template expresses.

Footprint favours rows as well. A triplestore maintains several index permutations of the same statements, so a
graph that PostgreSQL fits into a few gigabytes needs a larger instance to hold, and the licence it usually
carries has no counterpart in the hosting figures either, which widens the gap further at every size.

None of this is measured. Running the `keep-suite` query set against both backends over a single dataset would
turn the table above into evidence rather than the structural expectation it currently records.

A triplestore still wins two cases outright, and neither is a retrieval question. Inference over an ontology has no
counterpart here, and a public SPARQL endpoint is something a row store cannot offer at all. A deployment needing
either keeps `keep-sparql` whatever the table above says, since no amount of retrieval speed substitutes for a
capability the engine underneath simply does not have, and both stores stand behind one `Store` contract anyway.
