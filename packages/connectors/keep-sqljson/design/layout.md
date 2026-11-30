---
title: SQL/JSON Storage Layout
summary: How @grafctory/keep-sqljson lays resources out on its first target and which decisions are still open
description: |
  Layout notes for the document-storage connector tracked as grafctory/keep#31: the table a store writes to, where
  references live, how localised text and nested resources are carried, and what the layout asks of the instance.
---

# Scope

These notes sit one level below the [design notes](index.md), which argue why a document layout is worth having.
What follows is the layout itself: the table a store writes to, the form a reference takes, and the shape of the
values a decoder reads back. Everything here is shape-driven, so no property name, no type and no locale ever
appears in a structure the connector creates or in an index a person is later asked to add.

One rule governs the whole layout. Nothing a shape change touches may require DDL, because a shape changes at
runtime while a table does not. Every decision below is settled by that rule before performance is weighed.

# The Resource Table

A store is one table, created once and never altered afterwards. The statements through this document are spelled
for PostgreSQL, the first target, so `jsonb` stands where the standard writes `json`, and the operators below have
`json_value`, `json_query` and `json_exists` as their standard equivalents wherever an engine offers only those:

```sql
create table if not exists resources (
    id      text primary key,
    type    text not null,
    body    jsonb not null,
    updated timestamptz not null default now()
);
```

`id` holds the absolute IRI and is the join target of every property path, so the primary key index is the one
index the layout requires. `type` holds the shape discriminator outside the body, because nearly every collection
query filters on it and it is the single path whose selectivity is known before any query arrives. `body` holds
every other property of the resource, so a read is one row and a write is one row.

`updated` costs a few bytes and buys a change feed by polling where logical decoding is unavailable. That matters
now that engines beyond PostgreSQL are candidates, since the wire-protocol reimplementations are the likeliest to
lack replication slots and the likeliest to need their change feed assembled some other way.

A table per shape would answer faceted queries better and is what the relational connector of #1 exists to do. It is
out of the question here, since it would turn every shape change into a migration of its own.

# References

Where a reference lives is the one layout question without an obvious answer. Each option wins a different half of
the retrieval model and gives up the other, so the choice turns on which half the workload actually exercises.

|                  | inline in the body               | edge table                          | both                 |
|------------------|----------------------------------|-------------------------------------|----------------------|
| forward hop      | join on an extracted path        | join on a `(source, property)` key  | inline               |
| reverse hop      | containment, served by the GIN   | the same key, read the other way    | edge                 |
| transitive hop   | recursive walk with extraction   | recursive walk on one narrow table  | edge                 |
| captive cascade  | the connector walks and deletes  | a foreign key cascades for it       | edge                 |
| resource read    | one row, nothing to reassemble   | a row plus a join to rebuild it     | one row              |
| write            | one row                          | two statements in one transaction   | two statements       |

The reverse row is the one usually miscounted. A reverse hop is a containment test, which the single GIN over the
body already answers, so no expression index per property is needed and the edge table wins nothing there. Its real
advantages are transitive walks and a cascade the database enforces rather than the connector.

Start inline. The design notes already treat transitive paths as the one place this layout trails a triplestore,
and argue that the workload driving them is shallow and narrow. Should measurement contradict that, the edge table
arrives as a derived structure maintained inside the same transaction, which is the third column above, leaving the
document the one source of truth and the edge table something a rebuild can always reconstruct from it.

A forward hop reads the reference out of the body and joins on the primary key:

```sql
select child.body
from resources parent
join resources child on child.id = parent.body ->> 'supervisor'
where parent.type = 'Person'
```

A reverse hop tests containment instead, so one index serves every property:

```sql
select child.body
from resources child
where child.type = 'Person'
  and child.body @> jsonb_build_object('supervisor', $1)
```

A transitive hop walks the same extraction recursively, one index lookup per level:

```sql
with recursive broader(id) as (
    select $1
    union
    select step.body ->> 'broader'
    from resources step
    join broader on step.id = broader.id
    where step.body ? 'broader'
)
select id from broader
```

Each form above reads a single-valued property. The shape states the cardinality, so the encoder knows when the
value is an array and wraps the extraction in `jsonb_array_elements_text` accordingly. Nothing in the stored data
distinguishes the two, which keeps a cardinality change a shape edit rather than a migration.

# Localised Text

A localised property carries an object of tag against text, matching the QEST form exactly:

```json
{ "label": { "en": "Widget", "it": "Dispositivo" } }
```

Decoding is then the identity, and a tag-priority lookup is a `coalesce` over the locales the request asked for,
built in the order it asked for them. The alternative, an array of tag and text pairs, makes every lookup a lateral
over the array and buys nothing in return, since neither form carries a tag the other cannot.

# Nested Resources

An embedded resource nests inside its captor's body, since it has neither identity nor an independent lifecycle.
Nothing about it reaches the table beyond the row its captor occupies, and nothing outside that row can refer to it.

A captive resource gets a row of its own, since it has both identity and a lifecycle, and is cascade-deleted with
its captor. With references inline the cascade is a recursive delete the connector issues, which is one statement
rather than a walk in application code, so the absence of a foreign key costs little.

# Indexes the Layout Implies

The primary key is the only index a store requires, and a deployment may well never need a second one. Two more
earn consideration as a collection grows, and both are added by a person reading measurements rather than by a
connector reading the query in hand and guessing at the mix the rest of the deployment sends:

- **One GIN over the body**, which serves containment and key existence for every property at once, and therefore
  answers reverse hops, set membership and unset tests without naming a path. Use the default operator class rather
  than `jsonb_path_ops`, which is smaller and faster for containment alone but cannot answer key existence.
- **An expression index per hot path**, for the predicates a GIN cannot serve: ranges, ordering, word-step search
  and faceted grouping. These are the paths the query mix names, so they are added once it is known.

# Bootstrap

The promise that the connector asks for a connection string and nothing else cannot be literally true, because the
table above has to exist before the first write. There are two honest ways to close that gap, and which one a
deployment takes is an operational choice rather than a layout decision these notes can settle for it:

- the connector runs `create table if not exists` once at first use, which needs `create` on the schema that one
  time and nothing beyond the privilege to write a row at every moment following it, shape changes included
- an operator creates the table from a published snippet, and the connector then runs with no DDL privilege at all

Either way the claim to make is the one that holds at every later moment: no DDL on a shape change, no migration
step and no downtime. The design notes state it in those terms rather than in the stronger form, which an alert
reader would catch out on a first reading and discount everything standing beside it.

# Open Questions

- **When the edge table earns its place**, which only a measured transitive workload settles, and which the
  inline-first decision above defers deliberately rather than answers ahead of any evidence. The recursive form of
  a transitive step follows from the same decision, so the transitive paths of
  [grafctory/qest#4](https://github.com/grafctory/qest/issues/4) are settled by it rather than alongside it.
- **Multi-valued word-step matching**, where holding every search token to one value costs a lateral over the array
  while reading the array as one text lets tokens match across sibling values. See the
  [implementation notes](implementation.md#open-questions), which carry the query-building half of this question.
- **Whether `type` stays a bare discriminator**, or carries the full shape identity where a store holds resources
  whose type names collide across namespaces, which a single-tenant store never notices and a shared one must.
