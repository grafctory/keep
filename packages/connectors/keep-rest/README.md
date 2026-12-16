# @grafctory/keep-rest

[![npm](https://img.shields.io/npm/v/@grafctory/keep-rest)](https://www.npmjs.com/package/@grafctory/keep-rest)

REST/JSON proxy connector for the [@grafctory/keep](https://github.com/grafctory/keep) model-driven linked data storage
framework.

Gives an application access to a remote REST service through the same
[`Store`](https://grafctory.github.io/keep/modules/_grafctory_keep.html) API as every other connector: each data operation
is round-tripped to the service rather than applied to a local backing store. Inputs are shape-validated before the
request is sent. Retrieval responses are validated as well, since the remote service is treated as untrusted by default.

> [!IMPORTANT]
> **Transaction Isolation** — None. REST has no native transaction support: operations apply eagerly with no
> cross-call isolation, and an `execute` task that throws after partial server-side mutations does not roll them back.

> [!IMPORTANT]
> **Mutation Events** — Limited to mutations issued through this store; mutations from other clients sharing the remote
> service are not observed.

# Installation

```shell
npm install @grafctory/keep-rest
```

# Usage

> [!NOTE]
>
> This section introduces essential concepts; for complete coverage, see the
> [API reference](https://grafctory.github.io/keep/modules/_grafctory_keep-rest.html).

## Wiring a Store

Call `createRESTStore` to obtain a `Store` proxying a remote REST service over the global `fetch`:

```typescript
import { createRESTStore } from "@grafctory/keep-rest";

const store = createRESTStore();

const product = await store.lookup({
	entry: "http://example.com/products/1",
	shape: ProductShape,
	model: {
		name: {},
		price: {}
	}
});
```

Pass a `fetch`-compatible transport as the `fetch` option to route requests through a configured client, for instance
one adding authentication headers. Pass `trusted: true` to skip validation of retrieval responses, but only when the
remote service is trusted to deliver shape-conforming data.

Partial updates through `mutate` travel as `PATCH` requests carrying only the members they change. They are checked
locally on those members alone, so the service must hold the resource as changed to its shape and reject it if not.

Lookups are checked locally against their
[retrieval scope](https://grafctory.github.io/keep/types/_grafctory_keep.index.StoreScope.html) before any request is
sent. The scope is closed by default, so a lookup stating none retrieves no linked resources and no collections. Pass a
`scope` option to set wider default bounds. The default is a fallback, not a ceiling, so each lookup may still state
wider or narrower bounds of its own. Cap any bounds taken from an untrusted client before passing them to the store:

```typescript
const store = createRESTStore({ scope: { depth: 2, limit: 100 } });
```

# Support

- open an [issue](https://github.com/grafctory/keep/issues) to report a problem or to suggest a new feature
- start a [discussion](https://github.com/grafctory/keep/discussions) to ask a how-to question or to share an idea

# License

This project is licensed under the Apache 2.0 License –
see [LICENSE](https://github.com/grafctory/keep?tab=Apache-2.0-1-ov-file) file for details.
