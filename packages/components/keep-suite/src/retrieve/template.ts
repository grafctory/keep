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

import { isObject, isString } from "@grafctory/core";
import { beforeAll, describe, expect, it } from "vitest";
import { lookup, type TestFactory } from "../index.core.js";
import { collections } from "../toys.core.js";
import { Category, Product, Products, Vendor, Vendors } from "../toys.js";


const { categories, products, vendors } = collections;


export function testRetrieveTemplate(factory: TestFactory): void {

	const AF001 = lookup(products, { sku: "AF-001" });


	describe("template", () => {

		beforeAll(factory(async ({ populate }) => { await populate(); }).hook);


		describe("scalar properties — §5.3", () => {

			describe("literals", () => {

				it("should project requested scalar fields", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					// §5.3: a placeholder carries no value of its own, so every leaf is the atomic `{}`
					// placeholder, and each retrieved value comes back under the key of its own property

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { sku: {}, price: {}, stock: {}, condition: {} }
					});

					expect(result?.sku).toBe(AF001.sku);
					expect(result?.price).toBe(AF001.price);
					expect(result?.stock).toBe(AF001.stock);
					expect(result?.condition).toBe(AF001.condition);

				}));

				it("should exclude fields not specified in the model", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { price: {} }
					});

					expect(result?.price).toBe(AF001.price);
					expect(result).not.toHaveProperty("sku");
					expect(result).not.toHaveProperty("name");

				}));

				it("should return undefined for an absent optional scalar", factory(async ({ store }) => {

					const noLaunched = lookup(products, p => p.launched === undefined);

					if ( !noLaunched ) { return; }

					const result = await store.lookup({
						entry: noLaunched.id,
						shape: Product,
						model: { sku: {}, launched: {} }
					});

					expect(result?.sku).toBe(noLaunched.sku);
					expect(result?.launched).toBeUndefined();

				}));

			});

			describe("references (id-only)", () => {

				it("should return a required scalar reference as id", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { vendor: {} }
					});

					expect(result?.vendor).toBe(AF001.vendor);

				}));

				it("should return an optional reference as id when present", factory(async ({ store }) => {

					const child = lookup(categories, { code: "1100" });

					if ( !child ) { return; }

					const result = await store.lookup({
						entry: child.id,
						shape: Category,
						model: { broader: {} }
					});

					expect(result?.broader).toBe(child.broader);

				}));

				it("should return an optional reference as undefined when absent", factory(async ({ store }) => {

					const root = lookup(categories, { code: "1000" });

					if ( !root ) { return; }

					const result = await store.lookup({
						entry: root.id,
						shape: Category,
						model: { broader: {} }
					});

					expect(result?.broader).toBeUndefined();

				}));

			});

			describe("references (expanded)", () => {

				it("should expand a scalar reference with properties", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					const expected = lookup(vendors, { id: AF001.vendor });

					if ( !expected ) { return; }

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { vendor: { name: {}, email: {}, code: {} } }
					});

					expect(result?.vendor?.name).toBe(expected.name);
					expect(result?.vendor?.email).toBe(expected.email);
					expect(result?.vendor?.code).toBe(expected.code);

				}));

				it("should exclude unrequested fields on an expanded reference", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { vendor: { name: {} } }
					});

					expect(result?.vendor?.name).toBeDefined();
					expect(result?.vendor).not.toHaveProperty("email");
					expect(result?.vendor).not.toHaveProperty("code");

				}));

				it("should expand self-referential reference with properties", factory(async ({ store }) => {

					const child = lookup(categories, { code: "1100" });

					if ( !child?.broader ) { return; }

					const parent = lookup(categories, { id: child.broader });

					if ( !parent ) { return; }

					const result = await store.lookup({
						entry: child.id,
						shape: Category,
						model: { broader: { code: {}, title: { en: {} } } }
					});

					expect(result?.broader?.code).toBe(parent.code);
					expect(result?.broader?.title?.en).toBe(parent.title.en);

				}));

				it("should expand nested references three levels deep", factory(async ({ store }) => {

					const leaf = lookup(categories, { code: "1110" });
					const mid = lookup(categories, { code: "1100" });
					const root = lookup(categories, { code: "1000" });

					if ( !leaf || !mid || !root ) { return; }

					const result = await store.lookup({
						entry: leaf.id,
						shape: Category,
						model: {
							title: { en: {} },
							broader: { title: { en: {} }, broader: { title: { en: {} } } }
						}
					});

					expect(result?.title?.en).toBe(leaf.title.en);
					expect(result?.broader?.title?.en).toBe(mid.title.en);
					expect(result?.broader?.broader?.title?.en).toBe(root.title.en);

				}));

				it("should project root id and type together with expanded reference", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					const expected = lookup(vendors, { id: AF001.vendor });

					if ( !expected ) { return; }

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { id: {}, type: {}, vendor: { name: {} } }
					});

					expect(result?.id).toBe(AF001.id);
					expect(result?.type).toBe(AF001.type);
					expect(result?.vendor?.name).toBe(expected.name);

				}));

			});

		});

		describe("array properties — §5.3", () => {

			describe("literals", () => {

				it("should project multi-valued scalar fields", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { documents: {} }
					});

					expect(result?.documents).toBeInstanceOf(Array);
					expect([...(result?.documents ?? [])].sort()).toEqual([...AF001.documents].sort());

				}));

				// an absent plain-literal array (`Vendor.aliases`) is omitted, never surfaced as an empty array;
				// localised absence is probed separately, under the `localised properties` block of this suite

				it("should omit an absent optional array", factory(async ({ store }) => {

					const noAliases = lookup(vendors, v => v.aliases === undefined);

					if ( !noAliases ) { return; }

					const result = await store.lookup({
						entry: noAliases.id,
						shape: Vendor,
						model: { aliases: {} }
					});

					expect(result).not.toHaveProperty("aliases");

				}));

			});

			describe("references (id-only)", () => {

				it("should return multi-valued references as array of ids", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { categories: {} }
					});

					expect(result?.categories).toBeInstanceOf(Array);
					expect(result?.categories).toHaveLength(AF001.categories.length);
					expect([...(result?.categories ?? [])].sort())
						.toEqual([...AF001.categories].sort());

				}));

			});

			describe("references (expanded)", () => {

				it("should expand multi-valued references with properties", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					const fixtures = AF001.categories
						.map(id => lookup(categories, { id }))
						.filter(fixture => fixture !== undefined);

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { categories: { code: {}, title: { en: {} } } }
					});

					expect(result?.categories).toHaveLength(AF001.categories.length);

					result?.categories?.forEach(c => {

						const fixture = lookup(fixtures, { code: c.code });

						expect(fixture).toBeDefined();
						expect(c.title?.en).toBe(fixture?.title.en);

					});

				}));

			});

			describe("references (untargeted)", () => {

				// Category.matches declares no target shape, so its values are bare IRIs inside or outside the dataset,
				// and no shape describes the resources they identify, which are thus only retrievable as references

				const matched = lookup(categories, c => (c.matches?.length ?? 0) > 1);

				it("should return untargeted references as array of ids", factory(async ({ store }) => {

					if ( !matched ) { return; }

					const result = await store.lookup({
						entry: matched.id,
						shape: Category,
						model: { matches: {} }
					});

					expect([...(result?.matches ?? [])].sort()).toEqual([...(matched.matches ?? [])].sort());

				}));

				it("should omit absent untargeted references", factory(async ({ store }) => {

					const unmatched = lookup(categories, c => c.matches === undefined);

					if ( !unmatched ) { return; }

					const result = await store.lookup({
						entry: unmatched.id,
						shape: Category,
						model: { code: {}, matches: {} }
					});

					expect(result?.code).toBe(unmatched.code);
					expect(result).not.toHaveProperty("matches");

				}));

				it("should reject an expanded template over untargeted references", factory(async ({ store }) => {

					if ( !matched ) { return; }

					await expect(store.lookup({
						entry: matched.id,
						shape: Category,
						model: { matches: { id: {} } }
					})).rejects.toBeInstanceOf(RangeError);

				}));

			});

			describe("embedded resources", () => {

				it("should detail embedded resources inline", factory(async ({ store }) => {

					if ( !AF001?.reviews ) { return; }

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { reviews: { author: {}, rating: {} } }
					});

					expect(result?.reviews).toBeInstanceOf(Array);
					expect(result?.reviews).toHaveLength(AF001.reviews.length);
					expect(result?.reviews?.map(r => r.author).sort())
						.toEqual(AF001.reviews.map(r => r.author).sort());

				}));

				it("should detail all fields of embedded resources", factory(async ({ store }) => {

					if ( !AF001?.reviews ) { return; }

					const reviews = AF001.reviews;

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { reviews: { author: {}, posted: {}, rating: {}, content: { en: {} } } }
					});

					expect(result?.reviews).toHaveLength(reviews.length);

					result?.reviews?.forEach(r => {

						const fixture = lookup(reviews, { author: r.author });

						expect(fixture).toBeDefined();
						expect(r.posted).toBe(fixture?.posted);
						expect(r.rating).toBe(fixture?.rating);
						expect(r.content?.en).toBe(fixture?.content.en);

					});

				}));

				it("should omit the slot for a resource with no embedded", factory(async ({ store }) => {

					const noReviews = lookup(products, p => !p.reviews?.length);

					if ( !noReviews ) { return; }

					const result = await store.lookup({
						entry: noReviews.id,
						shape: Product,
						model: { reviews: { author: {}, rating: {} } }
					});

					expect(result).not.toHaveProperty("reviews");

				}));

			});

		});

		describe("localised properties — §5.4", () => {

			describe("canonical map form", () => {

				it("should detail single-valued localised by language range", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { name: { en: {} } }
					});

					expect(result?.name?.en).toBe(AF001.name.en);

				}));

				it("should exclude tags outside the requested range", factory(async ({ store }) => {

					const multiTag = lookup(products, p => Object.keys(p.name ?? {}).length > 1);

					if ( multiTag === undefined ) { return; }

					const result = await store.lookup({
						entry: multiTag.id,
						shape: Product,
						model: { name: { en: {} } }
					});

					expect(Object.keys(result?.name ?? {})).toEqual(["en"]);

				}));

				it("should detail exactly the requested tag subset", factory(async ({ store }) => {

					const enDe = lookup(products, p => ["en", "de"].every(t => t in (p.name ?? {})));

					if ( enDe === undefined ) { return; }

					const result = await store.lookup({
						entry: enDe.id,
						shape: Product,
						model: { name: { en: {}, de: {} } }
					});

					expect(Object.keys(result?.name ?? {}).sort()).toEqual(["de", "en"]);

				}));

				it("should include regional subtags matching a basic language range (§5.4)", factory(async ({ store }) => {

					// §5.4 / RFC 4647 basic filtering: a tag range matches a tag equal to it or extending it with
					// subtags, so the `en` range retrieves both the `en` and the regional `en-US` entries

					const regional = lookup(products, p => "en-US" in (p.name ?? {}));

					if ( regional === undefined ) { return; }

					// values of the tags the `en` range admits; language tags are case-insensitive
					// (RFC 5646 §2.1.1), so a backend MAY canonicalise `en-US` to `en-us`, and the tag
					// case is compared case-insensitively while the values must round-trip exactly

					const expected = Object.entries(regional.name)
						.filter(([tag]) => tag === "en" || tag === "en-US")
						.map(([, value]) => value);

					const result = await store.lookup({
						entry: regional.id,
						shape: Product,
						model: { name: { en: {} } }
					});

					expect(Object.keys(result?.name ?? {}).map(tag => tag.toLowerCase()).sort())
						.toEqual(["en", "en-us"]);
					expect(Object.values(result?.name ?? {}).sort())
						.toEqual(expected.sort());

				}));

				it("should detail multi-valued localised by language range", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					// §5.4: a multi-valued localised slot is retrieved as one tag-keyed map whose value is
					// the tag's string array (`{ en: [...] }`), not an array of singleton maps.

					const keywords = AF001.keywords?.en ?? [];

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { keywords: { en: {} } }
					});

					expect(result?.keywords?.en).toEqual(expect.arrayContaining([...keywords]));
					expect(result?.keywords?.en).toHaveLength(keywords.length);

				}));

				it("should include regional subtags in an array-per-tag basic language range (§5.4)", factory(async ({ store }) => {

					// §5.4 / RFC 4647 basic filtering on the array-per-tag path: the `en` range retrieves
					// both the `en` and the regional `en-US` keyword sets of a product carrying one, each
					// under its own tag; language tags are case-insensitive (RFC 5646 §2.1.1).

					const regional = lookup(products, p => "en-US" in (p.keywords ?? {}));

					if ( regional === undefined ) { return; }

					const expected = Object.entries(regional.keywords ?? {})
						.filter(([tag]) => tag === "en" || tag === "en-US")
						.flatMap(([, values]) => values)
						.sort();

					const result = await store.lookup({
						entry: regional.id,
						shape: Product,
						model: { keywords: { en: {} } }
					});

					expect(Object.keys(result?.keywords ?? {}).map(tag => tag.toLowerCase()).sort())
						.toEqual(["en", "en-us"]);
					expect(Object.values(result?.keywords ?? {}).flat().sort())
						.toEqual(expected);

				}));

			});

			describe("wildcard tag range", () => {

				it("should detail single-valued localised as full tag-range map", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { name: { "*": {} } }
					});

					expect(result?.name).toEqual(AF001.name);

				}));

				it("should detail multi-valued localised as full tag-range map", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					// §5.4: the `*` wildcard range returns the full map of a multi-valued localised slot

					const keywords = AF001.keywords?.en ?? [];

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: { keywords: { "*": {} } }
					});

					expect(result?.keywords?.en).toEqual(expect.arrayContaining([...keywords]));
					expect(result?.keywords?.en).toHaveLength(keywords.length);

				}));

			});

			describe("absence semantics", () => {

				it("should omit an absent optional localised", factory(async ({ store }) => {

					const noDescription = lookup(products, p => p.description === undefined);

					if ( !noDescription ) { return; }

					const result = await store.lookup({
						entry: noDescription.id,
						shape: Product,
						model: { description: { en: {} } }
					});

					expect(result).not.toHaveProperty("description");

				}));

			});

		});

		describe("union properties — §5.5", () => {

			// §5.5: a union-typed property is addressed directly by a single placeholder or through the keyed
			// form, an object whose keys are opaque non-negative integer strings. The key never fixes the branch.
			// Each alternative placeholder is matched against the declared variants BY FORM instead (§5.3): the
			// atomic matches every variant it can stand for, and a template the nested-resource variants its
			// properties are valid on. An alternative MAY match several variants, retrieving each, but MUST match
			// at least one: an alternative matching no variant is unsatisfiable and rejected.

			const postalAddressTemplate = {
				label: { und: {}, en: {}, de: {}, fr: {}, it: {} },
				street: {},
				city: {},
				zip: {},
				country: {},
				comment: { en: {}, de: {}, fr: {}, it: {} }
			};

			const placeTemplate = {
				label: { und: {}, en: {}, de: {}, fr: {}, it: {} },
				latitude: {},
				longitude: {},
				opened: {},
				comment: { en: {}, de: {}, fr: {}, it: {} }
			};


			describe("via union shape", () => {

				// model derives the keyed form from the union() shape, one placeholder per branch; each placeholder
				// matches the branches it fits by form (§5.5), and retrieval returns the branch of the stored value

				it("should detail a single-valued union via the union shape", factory(async ({ store }) => {

					const addressed = vendors.filter(v => v.address !== undefined);

					await Promise.all(addressed.map(async vendor => {

						const result = await store.lookup({
							entry: vendor.id,
							shape: Vendor,
							model: {
								address: {
									"0": {},
									"1": postalAddressTemplate,
									"2": placeTemplate
								}
							}
						});

						expect(result?.address).toBeDefined();

						if ( isString(vendor.address) ) {
							expect(result?.address).toBe(vendor.address);
						}

						if ( isObject(vendor.address) ) {

							const address = result?.address;

							expect(isObject(address)).toBe(true);

							if ( isObject(address) && "street" in vendor.address ) {
								expect("street" in address && address.street).toBe(vendor.address.street);
								expect("city" in address && address.city).toBe(vendor.address.city);
							}

							if ( isObject(address) && "latitude" in vendor.address ) {
								expect("latitude" in address && address.latitude).toBe(vendor.address.latitude);
								expect("longitude" in address && address.longitude).toBe(vendor.address.longitude);
							}

						}

					}));

				}));

				it("should detail each member's single-valued union independently across a collection", factory(async ({ store }) => {

					// the members of a collection are expanded together, so each must come back under the branch
					// its own stored value singles out, never under the branch of a sibling member sharing the union

					const result = await store.lookup({
						entry: "https://data.example.net/vendors/",
						shape: Vendors,
						model: {
							members: {
								id: {},
								address: {
									"0": {},
									"1": { street: {}, city: {} },
									"2": { latitude: {}, longitude: {} }
								}
							}
						}
					});

					expect(result?.members).toHaveLength(vendors.length);

					vendors.forEach(vendor => {

						const address = result?.members?.find(member => member.id === vendor.id)?.address;

						if ( isString(vendor.address) ) {
							expect(address).toBe(vendor.address);
						} else if ( isObject(vendor.address) && "street" in vendor.address ) {
							expect(isObject(address) && "street" in address ? address.street : undefined).toBe(vendor.address.street);
						} else if ( isObject(vendor.address) && "latitude" in vendor.address ) {
							expect(isObject(address) && "latitude" in address ? address.latitude : undefined).toBe(vendor.address.latitude);
						} else {
							expect(address).toBeUndefined();
						}

					});

				}));

				it("should detail two union properties sharing variant shapes independently", factory(async ({ store }) => {

					// `address` and `contacts` both carry the PostalAddress and Place variants: each slot must come
					// back from its own stored values, the shared variant shapes never conflating the two

					const target = lookup(vendors, v =>
						isObject(v.address) && "street" in v.address && (v.contacts ?? []).some(c => isObject(c))
					);

					if ( target === undefined || !isObject(target.address) || !("street" in target.address) ) { return; }

					const result = await store.lookup({
						entry: target.id,
						shape: Vendor,
						model: {
							address: { "0": {}, "1": { street: {} }, "2": { latitude: {} } },
							contacts: { "0": {}, "1": {}, "2": { street: {} }, "3": { latitude: {} } }
						}
					});

					expect(isObject(result?.address) && "street" in result.address ? result.address.street : undefined)
						.toBe(target.address.street);
					expect(result?.contacts).toHaveLength(target.contacts?.length ?? 0);

				}));

				it("should accept an atomic placeholder over a union-typed property (§5.3)", factory(async ({ store }) => {

					// §5.3: the atomic placeholder asks for the value as it stands, so it reaches every variant of a
					// union-typed property; only variants retrieved to different depths need the keyed form

					const strAddr = lookup(vendors, v => typeof v.address === "string");

					if ( strAddr === undefined ) { return; }

					const result = await store.lookup({
						entry: strAddr.id,
						shape: Vendor,
						model: { address: {} }
					});

					expect(result?.address).toBe(strAddr.address);

				}));

				it("should detail a multi-valued union via the union shape", factory(async ({ store }) => {

					const withContacts = lookup(vendors, v => (v.contacts?.length ?? 0) > 0);

					if ( !withContacts?.contacts ) { return; }

					const result = await store.lookup({
						entry: withContacts.id,
						shape: Vendor,
						model: {
							contacts: {
								"0": {},
								"1": {},
								"2": postalAddressTemplate,
								"3": placeTemplate
							}
						}
					});

					expect(result?.contacts).toBeInstanceOf(Array);
					expect(result?.contacts).toHaveLength(withContacts.contacts.length);

				}));

				it("should return undefined for absent optional single union", factory(async ({ store }) => {

					const noAddress = lookup(vendors, v => v.address === undefined);

					if ( !noAddress ) { return; }

					const result = await store.lookup({
						entry: noAddress.id,
						shape: Vendor,
						model: {
							address: {
								"0": {},
								"1": postalAddressTemplate,
								"2": placeTemplate
							}
						}
					});

					expect(result?.address).toBeUndefined();

				}));

				it("should omit an absent multi-valued union", factory(async ({ store }) => {

					const noContacts = lookup(vendors, v => !v.contacts?.length);

					if ( !noContacts ) { return; }

					const result = await store.lookup({
						entry: noContacts.id,
						shape: Vendor,
						model: {
							contacts: {
								"0": {},
								"1": {},
								"2": postalAddressTemplate,
								"3": placeTemplate
							}
						}
					});

					expect(result).not.toHaveProperty("contacts");

				}));

			});

			describe("keyed form", () => {

				it("should single out the embedded branch by structure under an opaque key", factory(async ({ store }) => {

					// the slot key "0" carries no positional meaning: the nested Template singles out the PostalAddress
					// branch by structure, not by key index, and the partial keyed form requests that branch alone

					const withPostalAddress = lookup(vendors,
						v => isObject(v.address) && "street" in v.address
					);

					if ( !withPostalAddress
						|| !isObject(withPostalAddress.address)
						|| !("street" in withPostalAddress.address) ) { return; }

					const result = await store.lookup({
						entry: withPostalAddress.id,
						shape: Vendor,
						model: {
							address: {
								"0": postalAddressTemplate
							}
						}
					});

					expect(result?.address).toMatchObject({
						street: withPostalAddress.address.street,
						city: withPostalAddress.address.city
					});

				}));

				it("should single out a multi-valued embedded branch by structure", factory(async ({ store }) => {

					// over a multi-valued union, the nested Template singles out the PostalAddress branch of
					// Vendor.contacts whatever the slot key, and the partial keyed form skips the other branches

					const withPostalContact = lookup(vendors,
						v => Array.isArray(v.contacts) && v.contacts.some(c => isObject(c) && "street" in c)
					);

					if ( !withPostalContact || !Array.isArray(withPostalContact.contacts) ) { return; }

					const expected = withPostalContact.contacts.filter(c => isObject(c) && "street" in c);

					const result = await store.lookup({
						entry: withPostalContact.id,
						shape: Vendor,
						model: {
							contacts: {
								"0": postalAddressTemplate
							}
						}
					});

					expect(result?.contacts).toBeInstanceOf(Array);
					expect(result?.contacts).toHaveLength(expected.length);

				}));

				it("should reject an alternative matching no variant (§5.5)", factory(async ({ store }) => {

					// §5.3, §5.5: score is union(decimal, grade string); a template alternative matches only
					// nested-resource variants, and score declares none, so it is unsatisfiable and rejected.

					const vendor = lookup(vendors, v => v.score !== undefined);

					if ( !vendor ) { return; }

					await expect(store.lookup({
						entry: vendor.id,
						shape: Vendor,
						// @ts-expect-error the unsatisfiable alternative is rejected by the type as well
						model: { score: { "0": { name: {} } } }
					})).rejects.toBeInstanceOf(RangeError);

				}));

				it("should reject a keyed form mixing opaque keys with property identifiers (§5.5)", factory(async ({ store }) => {

					// §5.5: keyed-form keys are non-negative integer strings, a namespace disjoint from property
					// identifiers, so an object mixing the two key spaces is neither a keyed form nor a template

					const vendor = lookup(vendors, v => isObject(v.address) && "street" in v.address);

					if ( !vendor ) { return; }

					await expect(store.lookup({
						entry: vendor.id,
						shape: Vendor,
						model: { address: { "0": {}, street: {} } }
					})).rejects.toBeInstanceOf(RangeError);

				}));

			});

			describe("literal variants — §3.3", () => {

				// §5.3, §5.5: the atomic matches every variant, so over a union of literal variants it retrieves the
				// stored value whatever branch it belongs to: `Vendor.score` pairs a decimal with a grade, and
				// `Vendor.certified` adds a boolean and a year, a year coming back as its lexical form

				it("should retrieve every literal variant through the atomic", factory(async ({ store }) => {

					const result = await store.lookup({
						entry: "https://data.example.net/vendors/",
						shape: Vendors,
						model: { members: { id: {}, score: {}, certified: {} } }
					});

					expect(result?.members).toHaveLength(vendors.length);

					vendors.forEach(vendor => {

						const member = result?.members?.find(member => member.id === vendor.id);

						expect(member?.score).toEqual(vendor.score);
						expect(member?.certified).toEqual(vendor.certified);

					});

				}));

			});

			describe("text variant — §3.2", () => {

				// §3.2, §5.5: `Vendor.origin` pairs a text variant with the Place variant. An atomic alternative
				// addresses the region name as its coalesced label (§6.2), a locale alternative as its dictionary,
				// and a template alternative the Place. Alternatives reaching the same variant fold into one request
				// for it, a locale or template prevailing over the atomic and templates merging their properties.

				const regions = vendors.filter(v => isObject(v.origin) && !("latitude" in v.origin));
				const places = vendors.filter(v => isObject(v.origin) && "latitude" in v.origin);

				it("should retrieve each member's origin under the branch its stored value singles out", factory(async ({ store }) => {

					const result = await store.lookup({
						entry: "https://data.example.net/vendors/",
						shape: Vendors,
						model: {
							members: {
								id: {},
								origin: { "0": {}, "1": { latitude: {}, longitude: {} } }
							}
						}
					}, { locale: ["en"] });

					expect(result?.members).toHaveLength(vendors.length);

					vendors.forEach(vendor => {

						const origin = result?.members?.find(member => member.id === vendor.id)?.origin;

						if ( isObject(vendor.origin) && "latitude" in vendor.origin ) {
							expect(origin).toEqual({
								latitude: vendor.origin.latitude,
								longitude: vendor.origin.longitude
							});
						} else if ( isObject(vendor.origin) ) {
							expect(origin).toBe(vendor.origin.en);
						} else {
							expect(origin).toBeUndefined();
						}

					});

				}));

				it("should omit a folded text branch whose coalescing yields no value", factory(async ({ store }) => {

					// §3.2: the text variant contributes nothing where coalescing yields undefined

					const target = lookup(regions, v => isObject(v.origin) && !("de" in v.origin));

					if ( target === undefined ) { return; }

					const result = await store.lookup({
						entry: target.id,
						shape: Vendor,
						model: { origin: { "0": {}, "1": { latitude: {}, longitude: {} } } }
					}, { locale: ["de"] });

					expect(result).not.toHaveProperty("origin");

				}));

				it("should coalesce an und region name under the default priority (§6.2)", factory(async ({ store }) => {

					// §3.1, §6.2: an `und` entry is text like any other tag, matched by the text variant alongside
					// the Place variant and coalesced under the default priority, the single tag `und`

					const target = lookup(regions, v => isObject(v.origin) && "und" in v.origin);

					if ( target === undefined || !isObject(target.origin) || !("und" in target.origin) ) { return; }

					const result = await store.lookup({
						entry: target.id,
						shape: Vendor,
						model: { origin: { "0": {}, "1": { latitude: {}, longitude: {} } } }
					});

					expect(result?.origin).toBe(target.origin.und);

				}));

				it("should skip the folded text branch when only the Place is requested", factory(async ({ store }) => {

					// §5.5: variants left unmatched are skipped at retrieval, contributing no values

					const [region] = regions;
					const [place] = places;

					if ( region === undefined || place === undefined
						|| !isObject(place.origin) || !("latitude" in place.origin) ) { return; }

					const model = { origin: { "0": { latitude: {}, longitude: {} } } };

					const [regionResult, placeResult] = await Promise.all([
						store.lookup({ entry: region.id, shape: Vendor, model }, { locale: ["en"] }),
						store.lookup({ entry: place.id, shape: Vendor, model }, { locale: ["en"] })
					]);

					expect(regionResult).not.toHaveProperty("origin");
					expect(placeResult?.origin).toEqual({
						latitude: place.origin.latitude,
						longitude: place.origin.longitude
					});

				}));

				it("should retrieve the text variant structurally through a locale alternative (§5.5)", factory(async ({ store }) => {

					const result = await store.lookup({
						entry: "https://data.example.net/vendors/",
						shape: Vendors,
						model: {
							members: {
								id: {},
								origin: { "0": { "*": {} }, "1": { latitude: {}, longitude: {} } }
							}
						}
					});

					expect(result?.members).toHaveLength(vendors.length);

					vendors.forEach(vendor => {

						const origin = result?.members?.find(member => member.id === vendor.id)?.origin;

						if ( isObject(vendor.origin) && "latitude" in vendor.origin ) {
							expect(origin).toEqual({
								latitude: vendor.origin.latitude,
								longitude: vendor.origin.longitude
							});
						} else {
							expect(origin).toEqual(vendor.origin);
						}

					});

				}));

				it("should fold an atomic and a locale alternative into the locale (§5.5)", factory(async ({ store }) => {

					// §5.5: both alternatives reach the text variant, and the locale prevails over the atomic, so the
					// region name is returned as its dictionary rather than as its coalesced label

					const [region] = regions;

					if ( region === undefined ) { return; }

					const result = await store.lookup({
						entry: region.id,
						shape: Vendor,
						model: { origin: { "0": {}, "1": { "*": {} } } }
					}, { locale: ["en"] });

					expect(result?.origin).toEqual(region.origin);

				}));

				it("should fold template alternatives over the Place by merging their properties (§5.5)", factory(async ({ store }) => {

					// §5.5: both templates reach the Place variant, and their properties merge into one request

					const [place] = places;

					if ( place === undefined || !isObject(place.origin) || !("latitude" in place.origin) ) { return; }

					const result = await store.lookup({
						entry: place.id,
						shape: Vendor,
						model: { origin: { "0": { latitude: {} }, "1": { longitude: {} } } }
					});

					expect(result?.origin).toEqual({
						latitude: place.origin.latitude,
						longitude: place.origin.longitude
					});

				}));

				it("should reject a direct locale over a union pairing text and resource variants (§5.4)", factory(async ({ store }) => {

					// §5.4: a property declaring both a text and a nested-resource variant leaves the object form
					// ambiguous, so it must be addressed through the keyed form, one alternative per variant

					const [region] = regions;

					if ( region === undefined ) { return; }

					await expect(store.lookup({
						entry: region.id,
						shape: Vendor,
						model: { origin: { "*": {} } }
					})).rejects.toBeInstanceOf(RangeError);

				}));

			});

			describe("string and text variants — §3.2", () => {

				// §3.1, §3.2: `Vendor.tagline` pairs a string variant with a text variant admitting `und` entries.
				// The two are told apart by wire form on ingress and fold into one string branch under the atomic: the
				// string variant contributes its plain value whatever the request priority, the text variant its
				// coalesced label under that priority (§6.2), an `und` entry included. A locale addresses the text
				// variant alone as its dictionary, directly or as an alternative prevailing over the atomic (§5.5).

				const undetermined = lookup(vendors, v => isObject(v.tagline) && Object.keys(v.tagline).join() === "und");

				it("should retrieve each member's tagline under the branch its stored value singles out", factory(async ({ store }) => {

					const result = await store.lookup({
						entry: "https://data.example.net/vendors/",
						shape: Vendors,
						model: { members: { id: {}, tagline: {} } }
					}, { locale: ["en"] });

					expect(result?.members).toHaveLength(vendors.length);

					vendors.forEach(vendor => {

						const tagline = result?.members?.find(member => member.id === vendor.id)?.tagline;

						expect(tagline).toEqual(isObject(vendor.tagline) ? vendor.tagline.en : vendor.tagline);

					});

				}));

				it("should not read an und text back as a plain string under a priority omitting und (§3.1)", factory(async ({ store }) => {

					// §3.1: a plain string never matches the text variant, so an `und` entry stays text, and it is
					// coalesced only under a language priority that names the `und` tag explicitly

					if ( undetermined === undefined ) { return; }

					const result = await store.lookup({
						entry: undetermined.id,
						shape: Vendor,
						model: { tagline: {} }
					}, { locale: ["en"] });

					expect(result).not.toHaveProperty("tagline");

				}));

				it("should coalesce an und text under the default priority (§6.2)", factory(async ({ store }) => {

					// §6.2: with no priority supplied, the whole priority defaults to the single tag `und`

					if ( undetermined === undefined || !isObject(undetermined.tagline) ) { return; }

					const result = await store.lookup({
						entry: undetermined.id,
						shape: Vendor,
						model: { tagline: {} }
					});

					expect(result?.tagline).toBe(undetermined.tagline.und);

				}));

				it("should retrieve only the localised taglines through a direct locale (§5.4)", factory(async ({ store }) => {

					// §5.4, §5.5: a locale matches the text variant alone, so plain slogans are skipped

					const result = await store.lookup({
						entry: "https://data.example.net/vendors/",
						shape: Vendors,
						model: { members: { id: {}, tagline: { "*": {} } } }
					});

					expect(result?.members).toHaveLength(vendors.length);

					vendors.forEach(vendor => {

						const tagline = result?.members?.find(member => member.id === vendor.id)?.tagline;

						expect(tagline).toEqual(isObject(vendor.tagline) ? vendor.tagline : undefined);

					});

				}));

				it("should retrieve plain and selected localised taglines through atomic and locale alternatives (§5.5)", factory(async ({ store }) => {

					// §5.5: the atomic retrieves the plain slogans, and the locale prevails on the text variant,
					// returning only the requested tags and omitting localised slogans carrying none of them

					const result = await store.lookup({
						entry: "https://data.example.net/vendors/",
						shape: Vendors,
						model: { members: { id: {}, tagline: { "0": {}, "1": { en: {} } } } }
					});

					expect(result?.members).toHaveLength(vendors.length);

					vendors.forEach(vendor => {

						const tagline = result?.members?.find(member => member.id === vendor.id)?.tagline;

						expect(tagline).toEqual(!isObject(vendor.tagline) ? vendor.tagline
							: "en" in vendor.tagline ? { en: vendor.tagline.en }
								: undefined
						);

					});

				}));

			});

		});

		describe("empty-form elision", () => {

			// a top-level template stating no property requests nothing of the resource (§5.1): the storage layer
			// returns an empty object after the existence test succeeds, and `undefined` otherwise. Below the top
			// level `{}` is the atomic (§5.3), a request for the property's own value rather than an omission.

			describe("top-level", () => {

				it("should return empty object for empty template on existing resource", factory(async ({ store }) => {

					if ( !AF001 ) { return; }

					const result = await store.lookup({
						entry: AF001.id,
						shape: Product,
						model: {}
					});

					expect(result).toEqual({});

				}));

				it("should return undefined for empty template on unknown resource", factory(async ({ store }) => {

					const result = await store.lookup({
						entry: "https://data.example.net/products/UNKNOWN",
						shape: Product,
						model: {}
					});

					expect(result).toBeUndefined();

				}));

				it("should return empty object for empty template on a collection resource", factory(async ({ store }) => {

					// a catalogue is a stored resource like any other, so an empty template retrieves `{}` for it

					const result = await store.lookup({
						entry: "https://data.example.net/products/",
						shape: Products,
						model: {}
					});

					expect(result).toEqual({});

				}));

			});

		});

		describe("link semantics", () => {

			describe("reverse predicates and foreign references", () => {

				// the `broader` slot writes both its forward and its reverse triples, and the foreign `narrower`
				// slot exposes the reverse ones as a read-only view. The two concerns observe the same triples
				// through the same slot, so they share a single full-state probe via `includes`.

				it("should yield reverse-written triples through the foreign slot", factory(async ({
					store,
					includes
				}) => {

					const parent = lookup(categories, { code: "1000" });

					if ( !parent ) { return; }

					const children = categories.filter(c => c.broader === parent.id);

					if ( children.length === 0 ) { return; }

					expect(await includes({
						id: parent.id,
						narrower: children.map(c => c.id)
					}, Category)).toBe(true);

					const result = await store.lookup({
						entry: parent.id,
						shape: Category,
						model: { narrower: {} }
					});

					expect(result?.narrower).toBeInstanceOf(Array);
					expect(result?.narrower).toHaveLength(children.length);
					result?.narrower?.forEach(n => {

						expect(children.map(c => c.id)).toContain(n);

					});

				}));

			});

			describe("foreign references", () => {

				it("should expand a foreign reference with properties", factory(async ({ store }) => {

					const parent = lookup(categories, { code: "1000" });

					if ( !parent ) { return; }

					const children = categories.filter(c => c.broader === parent.id);

					const result = await store.lookup({
						entry: parent.id,
						shape: Category,
						model: { narrower: { code: {}, title: { en: {} } } }
					});

					expect(result?.narrower).toHaveLength(children.length);

					result?.narrower?.forEach(c => {

						const fixture = lookup(children, { code: c.code });

						expect(fixture).toBeDefined();
						expect(c.title?.en).toBe(fixture?.title.en);

					});

				}));

				it("should omit the slot for a leaf foreign reference", factory(async ({ store }) => {

					const leaf = lookup(categories, { code: "1110" });

					if ( !leaf ) { return; }

					const result = await store.lookup({
						entry: leaf.id,
						shape: Category,
						model: { narrower: {} }
					});

					expect(result).not.toHaveProperty("narrower");

				}));

				it("should not write or delete triples on retrieval through a foreign slot", factory(async ({
					store,
					includes,
					contains
				}) => {

					// a foreign reference is a read-only view, so retrieval through the slot writes nothing

					const parent = lookup(categories, { code: "1000" });

					if ( !parent ) { return; }

					const children = categories.filter(c => c.broader === parent.id);

					if ( children.length === 0 ) { return; }

					const childrenIds = children.map(c => c.id);

					const beforeExists = await contains(parent.id);
					const beforeIncludes = await includes({
						id: parent.id,
						narrower: childrenIds
					}, Category);

					await store.lookup({
						entry: parent.id,
						shape: Category,
						model: { narrower: {} }
					});

					expect(await contains(parent.id)).toBe(beforeExists);
					expect(await includes({
						id: parent.id,
						narrower: childrenIds
					}, Category)).toBe(beforeIncludes);

				}));

			});

		});

	});

}
