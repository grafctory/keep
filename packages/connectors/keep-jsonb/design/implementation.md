---
title: JSONB Connector Implementation
summary: What @grafctory/keep-jsonb carries over from the SPARQL connector, what it rewrites and what is unsettled
description: |
  Implementation notes for the document-storage connector tracked as grafctory/keep#31: the layers that port as
  they stand, the encoder work that shrinks rather than moves, and the questions still to settle before coding.
---

# What Carries Over

The planner, the spine and the pass drivers carry over as they stand, being shape-driven or language-neutral. What
gets rewritten is the emitters and the clause assembly of each pass, which is precisely the split that the
five-layer architecture of the existing connector was drawn in order to make cheap to cross.

The collection encoder is where the effort drops rather than moves. Most of the largest file in `keep-sparql`
compensates for the absence of window functions: a windowed plan over several owners runs one arm per owner, under
an outer query restating the ordering across their union. SQL says that in one `row_number() over (partition by …)`,
and an aggregate over an empty collection falls out of a `left join` with `coalesce` instead of optional bindings
nested under subselects. Decoding shrinks for the same reason retrieval does, since a resource arrives as a
single document rather than as a spread of rows waiting to be gathered back into one.

# Open Questions

Where a reference lives, how localised text is carried and what a nested resource occupies are settled in the
[layout notes](layout.md), which also records what those decisions leave open. Two questions belong to query
building rather than to storage, and both have to be answered before the first pass is written:

- **Union variant ranks**: shapes carry the expected type of every property, so stored values need no type tag and
  the decoder reads each one through the shape it belongs to. A union-typed sort key is the exception, because the
  total ordering ranks by native type inside SQL where no shape is at hand, and `jsonb_typeof` separates string from
  number and boolean while seeing one JSON string for both a temporal value and a plain one.
- **Word-step matching**: QEST is relaxing `~` from a case-insensitive substring test to a best-effort word-step
  search, case- and accent-insensitive as far as the backend reaches. PostgreSQL covers the word step with
  `to_tsvector('simple', …)` matched against a `to_tsquery` of prefixed tokens, and folds accents through the
  two-argument `unaccent`, which stays immutable and so remains open to an expression index. What needs settling is
  the multi-valued target, since holding every token to a single value costs a lateral over the array, while reading
  the array as one text pays a single index lookup and lets tokens match across sibling values.
