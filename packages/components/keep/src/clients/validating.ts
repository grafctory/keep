/*
 * Copyright © 2025-2026 Metreeca srl
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * Validating store wrapper.
 *
 * Guards a {@link StoreClient} against malformed requests, checking entries, models and states against the request
 * shape before they reach the backend. Retrieval responses from untrusted sources can be re-validated as well.
 *
 * @module
 */

import { validate } from "@grafctory/blue";
import type { ResourceShape } from "@grafctory/blue/resource";
import { blueprint, type Match } from "@grafctory/blue/value";
import { error, type Lazy, type Optional } from "@grafctory/core";
import type { Relay } from "@grafctory/core/relay";
import { isNestedIRI } from "@grafctory/core/resource";
import { type Trace, TraceError } from "@grafctory/core/trace";
import { immutable } from "@grafctory/core/values";
import type { Template } from "@grafctory/qest/model";
import { isReference, type Reference, type Resource } from "@grafctory/qest/state";
import { fill } from "../index.core.js";
import type { Store, StoreClient, StoreScope } from "../index.js";


/**
 * Creates a validating store backed by a delegate.
 *
 * Each method validates its inputs against the supplied shape before forwarding the request to `store`:
 *
 * - `entry` must be an absolute IRI with no query string and no fragment; otherwise the request is rejected with a
 *   {@link !RangeError RangeError}
 * - `model` is validated as a {@link @grafctory/blue!validate | template} for {@link StoreClient.lookup lookup},
 *   within the bounds of the caller's {@link StoreScope | retrieval scope}, and as a collection slice for
 *   {@link StoreClient.create create}, which no retrieval bound applies to as it retrieves nothing
 * - `state.id`, if present, must be nested under `entry` for {@link StoreClient.create create}, and equal to `entry`
 *   for {@link StoreClient.update update} and {@link StoreClient.insert insert}; otherwise the request is rejected
 *   with a {@link !RangeError RangeError}
 * - `state` is validated as a resource with captive expansion capped at depth `0`, so inline captive batches are
 *   rejected; {@link StoreClient.create create} validates it against the shape of the collected resources, and
 *   {@link StoreClient.update update} and {@link StoreClient.insert insert} against the supplied shape
 * - the `state` of {@link StoreClient.mutate mutate} is validated as a partial update, and only the members it states
 *   are held to the shape. A patch is rejected with a {@link @grafctory/core!TraceError | TraceError} if it deletes a
 *   required member, states an undeclared or foreign member or an inline captive batch, or carries an `id` other
 *   than `entry`. The wrapped client must then hold the resource as changed to the shape as a whole, since only it
 *   knows the stored members the patch leaves out and the constraints binding them to the stated ones
 *
 * The `trusted` option controls whether {@link StoreClient.lookup lookup} responses are re-validated against the
 * shape, as narrowed by the caller's `model`. It defaults to `false`, the safe choice for connectors whose source may
 * deliver non-conforming data, such as a remote REST endpoint. Local stores that compute results themselves can pass
 * `trusted: true` to skip the redundant check.
 *
 * The `scope` option fills in the members a {@link StoreClient.lookup lookup} scope leaves out. A deployment that
 * trusts its callers states wide bounds there once, and the wrapped store receives each lookup scope as filled in.
 * The option is a fallback rather than a ceiling, so it never caps the bounds a lookup states for itself.
 *
 * Validation failures surface as {@link @grafctory/core!TraceError | TraceError} or {@link !RangeError RangeError}
 * rejections, in line with the unified {@link Store} error channel.
 *
 * @param store - Inner StoreClient receiving the validated requests
 * @param options - Optional validation options, and the default retrieval scope
 *
 * @returns An immutable {@link StoreClient} wrapping `store` with input validation
 */
export function createValidatingStore(store: StoreClient, {

	trusted = false,
	scope = {}

}: {

	/**
	 * Whether to skip re-validation of {@link StoreClient.lookup lookup} responses against the shape, as narrowed by
	 * the caller's `model`.
	 *
	 * @defaultValue `false`, treating the wrapped store as untrusted
	 */
	readonly trusted?: boolean

	/**
	 * The {@link StoreScope | retrieval scope} that fills in the members a {@link StoreClient.lookup lookup} scope
	 * leaves out, one by one, before the `model` of the lookup is checked against its bounds.
	 *
	 * It is a fallback, not a ceiling. A bound the lookup states wins even when it is wider, so a service taking the
	 * scope from an untrusted client must cap it before calling the store, as this option never will.
	 *
	 * @defaultValue `{}`, leaving every lookup within the closed default bounds
	 */
	readonly scope?: StoreScope

} = {}): StoreClient {

	return immutable({

		async lookup({ virtual, entry, shape, model }, opts) {

			const $scope = fill(opts, scope);

			return store.lookup({

				virtual,

				entry: assertEntry(entry),
				shape,

				model: assertModel(model, shape, $scope)

			}, $scope).then(result => {

				// ;(cast) blue types the validated copy by its own `Delivery` inference rather than by the `Match`
				// the store states; the copy is returned, rather than the raw response, as it carries the verdict

				return (trusted || result === undefined ? immutable(result) : validate(result, { shape, scope: model })({
					value: value => value,
					trace: trace => { throw new TraceError("invalid response", trace ?? []); }
				})) as Optional<Match<typeof shape, typeof model>>;

			});

		},

		async create({ entry, shape, model, state }) {

			const $entry = assertEntry(entry);

			// the slice names a collection without retrieving it, so no retrieval bound applies

			const $model = assertModel(model, shape, { stats: true, depth: Infinity, limit: Infinity });

			// the new resource is validated against the shape the collecting property ranges over, and a stated
			// identifier is held to the collection it is created through

			const plan = blueprint(shape, $model);
			const { id }: Resource = state;

			const $state: typeof state = id === undefined || isReference(id) && isNestedIRI($entry, id) ? state
				: error(new RangeError(`unexpected state id <${String(id)}> outside entry <${entry}>`));

			// the validator hands back the state itself where it passes, so the typed input is relayed as it
			// stands once the check has run, the blueprint being resolved at runtime rather than typed

			return store.create({
				entry: $entry,
				shape,
				model: $model,
				state: assertState($state, validate($state, { shape: plan, depth: 0 }))
			});

		},

		async update({ entry, shape, state }) {

			const $entry = assertEntry(entry);

			return store.update({

				entry: $entry,
				shape,

				state: assertState(state, validate(assertIdentity($entry, state), { shape, depth: 0 }))

			});

		},

		async mutate({ entry, shape, state }) {

			const $entry = assertEntry(entry);

			// only the members the patch states are checked here: the resource as changed is held to the shape by
			// whoever holds the members the patch leaves out, the wrapped store or the service behind it

			return store.mutate({

				entry: $entry,
				shape,

				state: assertState(state, validate(state, { shape, scope: "patch", entry: $entry, depth: 0 }))

			});

		},

		async delete({ entry, shape }) {

			return store.delete({ entry: assertEntry(entry), shape });

		},


		async insert({ entry, shape, state }) {

			const $entry = assertEntry(entry);

			return store.insert({

				entry: $entry,
				shape,

				state: assertState(state, validate(assertIdentity($entry, state), { shape, depth: 0 }))

			});

		},

		async remove({ entry, shape }) {

			return store.remove({

				entry: assertEntry(entry),
				shape

			});

		}

	});


	function assertEntry(entry: Reference): Reference {

		if ( !isReference(entry) ) {
			throw new RangeError(`expected absolute IRI <${entry}>`);
		}

		if ( entry.includes("?") || entry.includes("#") ) {
			throw new RangeError(`unexpected query or fragment in <${entry}>`);
		}

		return entry;

	}

	function assertIdentity<T extends Resource>(entry: Reference, state: T): T {

		const { id }: Resource = state;

		return id === undefined || id === entry ? state
			: error(new RangeError(`mismatched state id <${String(id)}> for entry <${entry}>`));

	}

	function assertState<T>(state: T, validation: Relay<{
		readonly value: unknown
		readonly trace: Optional<Trace>
	}>): T {

		return validation({
			value: () => state,
			trace: trace => { throw new TraceError("invalid state", trace ?? []); }
		});

	}

	function assertModel<T extends Template>(model: T, shape: Lazy<ResourceShape>, {
		stats, depth, limit
	}: StoreScope): T {

		return validate<T>(model, { shape, scope: "model", stats, depth, limit })({
			value: value => value,
			trace: trace => { throw new TraceError("invalid model", trace ?? []); }
		});

	}

}
