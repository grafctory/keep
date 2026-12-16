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

import type { ResourceShape } from "@grafctory/blue/resource";
import { isArray, isObject, type Lazy, type Optional } from "@grafctory/core";
import { TraceError } from "@grafctory/core/trace";
import type { Patch, Resource, Value, Values } from "@grafctory/qest/state";
import { describe, expect, it } from "vitest";
import { lookup, type TestFactory } from "../index.core.js";
import { collections, loose, testProduct } from "../toys.core.js";
import { Category, Product, Vendor } from "../toys.js";


const { categories, vendors, products } = collections;


export function testPersistMutate(factory: TestFactory): void {

	/**
	 * Registers a test mutating one member and probing what the store holds for it afterwards: the new value where
	 * there is one, and none of the previous one either way, as a member is replaced or deleted whole.
	 */
	function mutates({ label, shape, samples, pick, slot, value, ...rest }: MemberCase): void {

		const expected = "expected" in rest ? rest.expected : value;

		it(`should ${label}`, factory(async ({ store, generate, includes }) => {

			const sample = lookup(samples, pick);

			if ( sample !== undefined ) {

				const existing: Resource = await generate(loose(sample), shape);
				const id = String(existing.id);

				await store.mutate({ entry: id, shape, state: loose({ [slot]: value }) });

				if ( expected !== undefined ) {
					expect(await includes(loose({ id, [slot]: expected }), shape)).toBeTruthy();
				}

				// each value the member previously held is probed on its own, scoped to the resource holding it,
				// so one left behind can't hide among the ones removed

				const previous = existing[slot];
				const probes: readonly Optional<Values>[] = isArray<Value>(previous)
					? previous.map(item => [item])
					: [previous];

				expect(await Promise.all(probes.map(probe => includes(loose({ id, [slot]: probe }), shape))))
					.not.toContain(true);

			}

		}));

	}

	/**
	 * Registers a test stating a mutation the store must refuse, leaving the stored state as it was.
	 */
	function rejects(label: string, shape: Lazy<ResourceShape>, sample: Resource, state: Patch): void {

		it(`should reject ${label}`, factory(async ({ store, generate, includes }) => {

			const existing: Resource = await generate(loose(sample), shape);

			await expect(store.mutate({ entry: String(existing.id), shape, state: loose(state) }))
				.rejects.toBeInstanceOf(TraceError);

			expect(await includes(loose(existing), shape)).toBeTruthy();

		}));

	}


	describe("mutate", () => {

		describe("contract", () => {

			it("should return the resource id for an existing resource", factory(async ({ store, generate }) => {

				const existing = await generate(products[0], Product);

				expect(await store.mutate({
					entry: existing.id,
					shape: Product,
					state: { price: 11.11 }
				})).toBe(existing.id);

			}));

			it("should return undefined for a non-existing resource", factory(async ({ store, excludes }) => {

				const missing = testProduct("MUT-MISS-001", "Missing Mutated Product");

				expect(await store.mutate({
					entry: missing.id,
					shape: Product,
					state: { price: 11.11 }
				})).toBeUndefined();

				// a conditional mutation that misses its target writes nothing

				expect(await excludes({ id: missing.id, price: 11.11 }, Product)).toBeTruthy();

			}));

			it("should keep the members the state leaves out", factory(async ({ store, generate, includes }) => {

				const existing = await generate(products[0], Product);

				await store.mutate({ entry: existing.id, shape: Product, state: { price: 77.77 } });

				expect(await includes({ ...existing, price: 77.77 }, Product)).toBeTruthy();

			}));

			it("should keep the members the state holds as undefined", factory(async ({
				store,
				generate,
				includes
			}) => {

				const existing = await generate(products[0], Product);

				await store.mutate({
					entry: existing.id,
					shape: Product,
					state: loose({ price: 77.77, stock: undefined })
				});

				expect(await includes({ ...existing, price: 77.77 }, Product)).toBeTruthy();

			}));

			it("should keep the resource as stored for a state stating no member", factory(async ({
				store,
				generate,
				includes
			}) => {

				const existing = await generate(products[0], Product);

				expect(await store.mutate({ entry: existing.id, shape: Product, state: {} })).toBe(existing.id);
				expect(await includes(existing, Product)).toBeTruthy();

			}));

			it("should accept a state whose id matches the entry", factory(async ({ store, generate, includes }) => {

				const existing = await generate(products[0], Product);

				await store.mutate({ entry: existing.id, shape: Product, state: { id: existing.id, price: 12.12 } });

				expect(await includes({ id: existing.id, price: 12.12 }, Product)).toBeTruthy();

			}));

			rejects("a state whose id differs from the entry", Product, products[0], {
				id: "https://data.example.net/products/other"
			});

			rejects("a member the shape doesn't declare", Product, products[0], { unknown: "x" });

			// Product holds a discount below its price, a check binding two members: a patch stating the price alone
			// is held to it against the discount it leaves out

			it("should reject a state breaking a check against a member it leaves out", factory(async ({
				store,
				generate,
				includes
			}) => {

				const discounted = lookup(products, product => product.discount !== undefined);
				const discount = discounted?.discount;

				if ( discounted !== undefined && discount !== undefined ) {

					const existing = await generate(discounted, Product);

					await expect(store.mutate({
						entry: existing.id,
						shape: Product,
						state: { price: -discount/2 }
					})).rejects.toBeInstanceOf(TraceError);

					expect(await includes(existing, Product)).toBeTruthy();

				}

			}));

			it("should accept a state passing a check against a member it leaves out", factory(async ({
				store,
				generate,
				includes
			}) => {

				const discounted = lookup(products, product => product.discount !== undefined);
				const discount = discounted?.discount;

				if ( discounted !== undefined && discount !== undefined ) {

					const existing = await generate(discounted, Product);
					const price = -discount*2;

					await store.mutate({ entry: existing.id, shape: Product, state: { price } });

					expect(await includes({ ...existing, price }, Product)).toBeTruthy();

				}

			}));

		});

		describe("scalar properties", () => {

			mutates({
				label: "replace a literal",
				shape: Product, samples: products, pick: () => true,
				slot: "price", value: 77.77
			});

			mutates({
				label: "replace a link",
				shape: Product, samples: products, pick: product => product.vendor !== "https://data.example.net/vendors/0002",
				slot: "vendor", value: "https://data.example.net/vendors/0002"
			});

			mutates({
				label: "delete an optional literal held as null",
				shape: Product, samples: products, pick: product => product.homepage !== undefined,
				slot: "homepage", value: null, expected: undefined
			});

			rejects("a literal breaking its constraints", Product, products[0], { price: -1 });
			rejects("a required literal held as null", Product, products[0], { price: null });

		});

		describe("array properties", () => {

			// Category.matches declares no target shape, so it admits IRIs inside and outside the dataset alike

			mutates({
				label: "replace an array of links",
				shape: Category, samples: categories, pick: category => isArray(category.matches) && category.matches.length > 0,
				slot: "matches",
				value: ["https://data.example.net/products/AF-001", "https://thesaurus.example.org/concepts/mutate"]
			});

			mutates({
				label: "replace embedded resources whole",
				shape: Product, samples: products, pick: product => isArray(product.reviews) && product.reviews.length > 0,
				slot: "reviews",
				value: [{
					label: { und: "2026-02-20 / Mutating User" },
					comment: { en: "This review replaced all previous reviews in the mutation" },
					author: "Mutating User",
					posted: "2026-02-20T14:30:00.000Z",
					rating: 5,
					content: { en: "This review replaced all previous reviews in the mutation" }
				}]
			});

			// ;(cast) the rows destructure as tuples rather than as arrays of their mixed cells

			([
				["null", null],
				["an empty array", []]
			] as const).forEach(([form, value]) => mutates({
				label: `delete embedded resources held as ${form}`,
				shape: Product, samples: products, pick: product => isArray(product.reviews) && product.reviews.length > 0,
				slot: "reviews", value, expected: undefined
			}));

			rejects("a required array held as empty", Product, products[0], { categories: [] });
			rejects("a relative link", Category, categories[0], { matches: ["relative/path"] });

		});

		describe("localised properties", () => {

			mutates({
				label: "replace a single-valued language map whole",
				shape: Product, samples: products, pick: product => Object.keys(product.name ?? {}).length > 1,
				slot: "name", value: { en: "Renamed Whole" }
			});

			mutates({
				label: "replace a multi-valued language map whole",
				shape: Product, samples: products, pick: product => product.keywords !== undefined,
				slot: "keywords", value: { en: ["replaced", "keywords"] }
			});

			// ;(cast) the literal slots index the samples, and the rows destructure as tuples

			([
				["null", "description", null],
				["an empty map", "description", {}],
				["an empty array", "description", []],
				["an empty tag entry", "keywords", { und: [] }]
			] as const).forEach(([form, slot, value]) => mutates({
				label: `delete a language map held as ${form}`,
				shape: Product, samples: products, pick: product => product[slot] !== undefined,
				slot, value, expected: undefined
			}));

			rejects("a required language map held as null", Product, products[0], { name: null });

		});

		describe("union properties", () => {

			mutates({
				label: "switch a single union from primitive to embedded",
				shape: Vendor, samples: vendors, pick: vendor => typeof vendor.address === "string",
				slot: "address",
				value: {
					label: { und: "MutatedCity, MutatedCountry" },
					street: "Mutated Street 2",
					city: "MutatedCity",
					zip: "67890",
					country: "MutatedCountry"
				}
			});

			it("should replace an embedded variant whole, dropping the members it leaves out", factory(async ({
				store,
				generate,
				includes,
				excludes
			}) => {

				// nothing is merged below the members of the resource, so an `opened` date the new place leaves out
				// is gone rather than carried over from the stored one

				const sample = lookup(vendors, vendor => isObject(vendor.address) && "opened" in vendor.address);

				if ( sample === undefined || !isObject(sample.address) || !("opened" in sample.address) ) { return; }

				const existing = await generate(sample, Vendor);
				const address = { label: { und: "Moved Place" }, latitude: 45.0, longitude: 9.0 };

				await store.mutate({ entry: existing.id, shape: Vendor, state: { address } });

				expect(await includes({ id: existing.id, address }, Vendor)).toBeTruthy();

				expect(await includes(loose({
					id: existing.id,
					address: { ...address, opened: sample.address.opened }
				}), Vendor)).toBeFalsy();

			}));

			mutates({
				label: "switch a single union from embedded to primitive",
				shape: Vendor, samples: vendors,
				pick: vendor => vendor.address !== undefined && typeof vendor.address === "object",
				slot: "address", value: "Switched to plain string address"
			});

			mutates({
				label: "replace a multi-valued union mixing variants",
				shape: Vendor, samples: vendors,
				pick: vendor => isArray(vendor.contacts) && vendor.contacts.length > 0,
				slot: "contacts", value: ["mutated@test.example.net", "+15550707"]
			});

			// literal-variant unions (§3.3): the branch a value is stored under is fixed by its value domain alone, so
			// a switch must retract the value held under the previous branch whatever datatype it was written with;
			// ;(cast) the literal slots and type names index the samples, and the rows destructure as tuples

			([
				["a literal union from decimal to grade", "score", "number", "C"],
				["a literal union from grade to decimal", "score", "string", 2.5],
				["a literal union from boolean to year", "certified", "boolean", "2001"],
				["a literal union from decimal to boolean", "certified", "number", false]
			] as const).forEach(([form, slot, held, value]) => mutates({
				label: `switch ${form}`,
				shape: Vendor, samples: vendors, pick: vendor => typeof vendor[slot] === held,
				slot, value
			}));

			// ;(cast) the literal slots index the samples, and the rows destructure as tuples

			([
				["a single union held as null", "address", null],
				["a literal union held as null", "score", null],
				["a single union held as an empty object", "address", {}],
				["a multi-valued union held as null", "contacts", null],
				["a multi-valued union held as an empty array", "contacts", []]
			] as const).forEach(([form, slot, value]) => mutates({
				label: `delete ${form}`,
				shape: Vendor, samples: vendors, pick: vendor => vendor[slot] !== undefined,
				slot, value, expected: undefined
			}));

		});

		describe("link semantics", () => {

			it("should rewrite reverse triples when a reverse-bearing slot is mutated", factory(async ({
				store,
				generate,
				includes,
				excludes
			}) => {

				// mutating `Category.broader` writes the new `narrower` inverse triple AND retracts the old one

				const child = lookup(categories, c => c.broader !== undefined);

				if ( !child ) { return; }

				const oldParent = lookup(categories, { id: child.broader });

				if ( !oldParent ) { return; }

				const newParent = lookup(categories,
					c => c.id !== oldParent.id && c.id !== child.id && c.broader === undefined
				);

				if ( !newParent ) { return; }

				const clonedOld = await generate(oldParent, Category);
				const clonedNew = await generate(newParent, Category);
				const clonedChild = await generate({ ...child, broader: clonedOld.id }, Category);

				await store.mutate({ entry: clonedChild.id, shape: Category, state: { broader: clonedNew.id } });

				expect(await includes({ id: clonedNew.id, narrower: [clonedChild.id] }, Category)).toBeTruthy();
				expect(await excludes({ id: clonedOld.id, narrower: [clonedChild.id] }, Category)).toBeTruthy();

			}));

			it("should retract reverse triples when a reverse-bearing slot is deleted", factory(async ({
				store,
				generate,
				excludes
			}) => {

				const child = lookup(categories, c => c.broader !== undefined);

				if ( !child ) { return; }

				const parent = lookup(categories, { id: child.broader });

				if ( !parent ) { return; }

				const clonedParent = await generate(parent, Category);
				const clonedChild = await generate({ ...child, broader: clonedParent.id }, Category);

				await store.mutate({ entry: clonedChild.id, shape: Category, state: { broader: null } });

				expect(await excludes({ id: clonedParent.id, narrower: [clonedChild.id] }, Category)).toBeTruthy();

			}));

			it("should preserve foreign references the state leaves out", factory(async ({
				store,
				generate,
				includes
			}) => {

				// the `narrower` view of the parent is owned by the `broader` link of the child, so a mutation of
				// the parent leaves it in place

				const child = lookup(categories, c => c.broader !== undefined);

				if ( !child ) { return; }

				const parent = lookup(categories, { id: child.broader });

				if ( !parent ) { return; }

				const clonedParent = await generate(parent, Category);
				const clonedChild = await generate({ ...child, broader: clonedParent.id }, Category);

				await store.mutate({
					entry: clonedParent.id,
					shape: Category,
					state: { title: { en: "Mutated Broader Title" } }
				});

				expect(await includes({ id: clonedParent.id, narrower: [clonedChild.id] }, Category)).toBeTruthy();

			}));

			// a foreign member is a read-only view over the links its target property owns, so a mutation stating one
			// is refused and writes nothing through it

			rejects("a foreign member", Category, categories[0], {
				narrower: ["https://data.example.net/categories/1000"]
			});

		});

	});

}


/**
 * A mutation of one member of a sample resource, with the facts it must leave in the store.
 */
type MemberCase = {

	readonly label: string

	readonly shape: Lazy<ResourceShape>
	readonly samples: readonly Resource[]

	/**
	 * Picks the sample to mutate; the test is skipped where no sample fits.
	 */
	readonly pick: (sample: Resource) => boolean

	readonly slot: string

	/**
	 * The value the mutation states for the member; `null` and the vacuous values delete it.
	 */
	readonly value: Patch[string]

	/**
	 * The value the member holds once mutated, where it differs from `value`; `undefined` for a deleted member.
	 */
	readonly expected?: Resource[string]

}
