# @grafctory/keep

[![npm](https://img.shields.io/npm/v/@grafctory/keep)](https://www.npmjs.com/package/@grafctory/keep)

Core model-driven storage API for the [@grafctory/keep](https://github.com/grafctory/keep) linked data storage framework.

Provides one backend-agnostic API for persisting and retrieving linked data resources, validated against their models
and retrieved through client-defined templates and queries. Resource models are defined with
[@grafctory/blue](https://github.com/grafctory/blue), and resource states and retrieval templates follow the data and
query models of [@grafctory/qest](https://github.com/grafctory/qest). Actual storage is delegated to backend
[connector packages](https://github.com/grafctory/keep#installation).

# Installation

```shell
npm install @grafctory/keep
```

# Usage

> [!NOTE]
>
> This section introduces essential concepts; for complete coverage, see the
> [API reference](https://grafctory.github.io/keep/modules/_grafctory_keep.html).

| Module                                  | Description              |
|-----------------------------------------|--------------------------|
| [@grafctory/keep][keep]                  | Model-driven storage API |
| **Stores**                              |                          |
| [@grafctory/keep/caching][caching]       | Caching store wrapper    |
| [@grafctory/keep/managing][managing]     | Managing store wrapper   |
| **Store Clients**                       |                          |
| [@grafctory/keep/validating][validating] | Validating store wrapper |
| [@grafctory/keep/batching][batching]     | Batching store client    |

[keep]: https://grafctory.github.io/keep/modules/_grafctory_keep.html

[validating]: https://grafctory.github.io/keep/modules/_grafctory_keep.validating.html

[batching]: https://grafctory.github.io/keep/modules/_grafctory_keep.batching.html

[caching]: https://grafctory.github.io/keep/modules/_grafctory_keep.caching.html

[managing]: https://grafctory.github.io/keep/modules/_grafctory_keep.managing.html

All store methods accept an `entry` that MUST be an absolute IRI without query string or fragment: non-conforming
entries reject with `RangeError`. `create` takes as `entry` the resource holding the collection, and as `model` a slice
naming the multi-valued property that holds it. An `id` stated in a `create` state MUST be nested under `entry`.
`model` and `state` are validated against the supplied shape, and validation failures reject with a `TraceError`.
Network, storage, and other processing errors reject with a structured `Problem`.

## Retrieving Resources

A lookup is closed by default. With no retrieval scope, it returns only the values a resource holds singly and the
links it holds. A scope opens the rest up to the bounds it states. `depth` admits linked resources, `limit` admits
collections and `stats` admits aggregate transforms such as `count` or `sum` over a collection.

```typescript
// single resource retrieval, expanding the linked vendor one level deep

const product = await store.lookup({
	entry: "http://example.com/products/1",
	shape: ProductShape,
	model: {
		name: {},
		price: {},
		vendor: {
			id: {},
			name: {}
		}
	}
}, { depth: 1 });

// collection retrieval with filtering, ordering, and pagination

const catalogue = await store.lookup({
	entry: "http://example.com/products/",
	shape: CatalogueShape,
	model: {
		products: {
			id: {},
			name: {},
			price: {},
			">=price": 50,        // price ≥ 50
			"~name": "widget",    // name contains "widget"
			"^price": 1,          // sort by price ascending
			"@": 0,               // offset
			"#": 25               // limit
		}
	}
}, { depth: 1, limit: 100 });

// virtual retrieval: the entry needn't be stored and its collections are
// read off every resource their range describes, not off stored links

const listing = await store.lookup({
	virtual: true,
	entry: "http://example.com/listings/products/",
	shape: CatalogueShape,
	model: {
		products: {
			id: {},
			name: {}
		}
	}
}, { depth: 1, limit: 100 });
```

Every store factory also takes a default `scope`, which fills in the bounds a lookup leaves out. A service that trusts
its callers can state wide bounds once, where the store is built, as here with a
[@grafctory/keep-sparql](https://github.com/grafctory/keep/tree/main/packages/connectors/keep-sparql) store:

```typescript
const store = createSPARQLStore(repository, { scope: { stats: true, depth: Infinity, limit: Infinity } });
```

> [!CAUTION]
> The default scope is a fallback, not a ceiling. A bound a lookup states replaces the default, even when it is wider.
> A service taking the scope from an untrusted client must cap it before calling the store. Grant such a client no
> more than the service is prepared to serve, and never an `Infinity` bound on any member of the scope.

## Creating and Updating Resources

```typescript
// creation within the collection holding the new resource, its identifier minted by the store unless stated

const product = await store.create({
	entry: "http://example.com/products/", shape: CatalogueShape, model: { products: {} }, state: {
		name: "Widget",
		price: 29.99,
		vendor: "http://example.com/vendors/acme"
	}
});

await store.update({
	entry: "http://example.com/products/42", shape: ProductShape, state: {
		id: "http://example.com/products/42",
		name: "Widget",
		price: 39.99,
		vendor: "http://example.com/vendors/acme"
	}
});

// partial update: each stated member is replaced whole, one held as null is deleted, the others are kept

await store.mutate({
	entry: "http://example.com/products/42", shape: ProductShape, state: {
		price: 34.99
	}
});
```

`update` and `mutate` resolve to `undefined` if the resource doesn't exist. The resource as changed by `mutate` must
still match its shape, so a change deleting a required member is rejected with a `TraceError`. The members a change
leaves out are checked as stored, so a store that buffers its writes inside an `execute` task checks them without the
earlier writes of that task, which reach the backend only once the task completes.

## Deleting Resources

```typescript
await store.delete({ entry: "http://example.com/products/42", shape: ProductShape });
```

## Loading Data

```typescript
// unconditionally upsert (create or replace)

await store.insert({
	entry: "http://example.com/products/42", shape: ProductShape, state: {
		id: "http://example.com/products/42",
		name: "Widget",
		price: 39.99,
		vendor: "http://example.com/vendors/acme"
	}
});

// unconditionally remove (silently succeeds if absent)

await store.remove({ entry: "http://example.com/products/42", shape: ProductShape });
```

## Observing Mutations

```typescript
const unsubscribe = store.observe(mutations => {
	for (const [id, exists] of Object.entries(mutations)) {
		console.log(exists ? "upserted" : "removed", id);
	}
}, "http://example.com/products/");

unsubscribe(); // stop receiving events
```

The second argument scopes the observer to the given resources and their descendants: pass a single reference or any
collection of them, omit it to receive all mutations, or pass an empty collection to skip registration altogether.

## Executing Transactions

```typescript
await store.execute(async store => {
	await store.create({ entry: catalogue, shape: CatalogueShape, model: { products: {} }, state: product });
	await store.update({ entry: inventory.id, shape: InventoryShape, state: inventory });
});
```

Cross-backend atomicity and isolation semantics, concurrency models, and the buffer-and-flush emulation pattern are
documented in the [Transaction Design](https://grafctory.github.io/keep/documents/_grafctory_keep.Transaction_Design.html)
companion document.

# Implementing Connectors

A backend connector implements the bare `StoreClient` interface against its native primitives, then wraps it with the
`createValidatingStore` helper from
[@grafctory/keep/validating](https://grafctory.github.io/keep/modules/_grafctory_keep.validating.html) for shape-driven
input validation and `createManagingStore` from
[@grafctory/keep/managing](https://grafctory.github.io/keep/modules/_grafctory_keep.managing.html) for mutation events,
transactional execution, and lifecycle:

```typescript
import type { StoreClient, Store } from "@grafctory/keep";
import { createManagingStore } from "@grafctory/keep/managing";
import { createValidatingStore } from "@grafctory/keep/validating";

function createMyStore(): Store {

	const backend: StoreClient = {

		lookup({ entry, shape, model }, scope) { /* query the backend, return matching data or undefined */ },

		create({ entry, shape, model, state }) { /* create under the collection, return the new entry or undefined */ },
		update({ entry, shape, state }) { /* update if present, return entry or undefined */ },
		mutate({ entry, shape, state }) { /* patch the stated members if present, return entry or undefined */ },
		delete({ entry, shape }) { /* delete if present, return entry or undefined */ },

		insert({ entry, shape, state }) { /* upsert unconditionally, return entry */ },
		remove({ entry, shape }) { /* remove unconditionally, return entry */ }

	};

	const client = createValidatingStore(backend, { trusted: true });

	return createManagingStore({

		execute: task => { /* run task(client) within a backend transaction */ },
		close: () => { /* release connections */ }

	});

}
```

Pass `trusted: true` to `createValidatingStore` when the backend is trusted to deliver shape-conforming data, so
`lookup` responses skip the redundant validation pass. Pass a `scope` to set the default retrieval scope of the store.
A connector factory takes a `scope` option of its own and hands it on here. The `execute` option of
`createManagingStore` is required. It runs every standalone call and the entire `execute` task body within the
backend's transaction primitive, and MUST call the task with a store client dedicated to that transaction. A
non-transactional backend supplies an `execute` applying the task directly to the client, and documents that a failing
task does not roll back. `close` is optional, and defaults to a no-op for a backend holding nothing to release.

`createValidatingStore` checks only the members a `mutate` patch states, as only the backend knows the members it
leaves out. The backend MUST hold the resource as changed to its shape before writing it, and reject the change with a
`TraceError` if it fails. A client built on `createBatchingStore` from
[@grafctory/keep/batching](https://grafctory.github.io/keep/modules/_grafctory_keep.batching.html) makes this check
for the backend, which then needs no check of its own before writing the members a patch states.

All errors reach the caller as promise rejections through the unified store error channel: `RangeError` for malformed
entries, `TraceError` for shape validation failures, `Problem` for network, storage, or other processing failures.
Connectors MUST preserve this contract: convert backend-specific exceptions into `Problem` rejections and let validation
rejections propagate untouched.

Each connector MUST document its supported transaction isolation level and mutation event scope per the conventions
defined in the [Transaction Design](https://grafctory.github.io/keep/documents/_grafctory_keep.Transaction_Design.html)
companion document.

## Testing

Use [@grafctory/keep-suite](https://github.com/grafctory/keep/tree/main/packages/components/keep-suite) to run the full
conformance suite against your connector:

```typescript
import { testStore } from "@grafctory/keep-suite";
import { describe } from "vitest";

describe("my-store", () => testStore({

	// open a store with schema but no data, and a default scope open to every retrieval

	open: () => createMyStore({ scope: { stats: true, depth: Infinity, limit: Infinity } }),

	contains: entry => { /* true if the resource has any stored data */ },
	includes: (probe, shape) => { /* true if every fact described by `probe` is present */ },
	excludes: (probe, shape) => { /* true if every fact described by `probe` is absent */ },

	populate: () => { /* clear and reload the sample dataset */ },
	generate: (sample, shape) => { /* insert an isolated copy of `sample` with a unique id */ },

	close: () => { /* optional: release store resources after all tests */ }

}));
```

Narrow the run to a subset of sub-suites or tests with the `target` and `ignore` options (for example,
`target: ["Retrieve", "PersistCreate"]`); see the
[API reference](https://grafctory.github.io/keep/modules/_grafctory_keep-suite.html) for the full list.

# Support

- open an [issue](https://github.com/grafctory/keep/issues) to report a problem or to suggest a new feature
- start a [discussion](https://github.com/grafctory/keep/discussions) to ask a how-to question or to share an idea

# License

This project is licensed under the Apache 2.0 License –
see [LICENSE](https://github.com/grafctory/keep?tab=Apache-2.0-1-ov-file) file for details.
