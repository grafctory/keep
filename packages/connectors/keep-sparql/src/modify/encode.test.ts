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
import type { Lazy } from "@grafctory/core";
import { createScope } from "@grafctory/core/scope";
import { createFlake } from "@grafctory/keep-flake";
import { base, Category, Product, toys } from "@grafctory/keep-suite/toys";
import type { Patch, Resource } from "@grafctory/qest/state";
import { type SPARQL, variable } from "@grafctory/wire-sparql";
import { describe, expect, it, vi } from "vitest";
import { encode } from "./encode.js";


describe("encode", () => {

	const entry = "http://example.com/resources/0001";


	/**
	 * The `where` clause of the clearing operation, the first in the update.
	 */
	function retraction(update: SPARQL): string {

		const start = update.indexOf(" where {") + " where {".length;
		const end = update.indexOf("}; ", start);

		return update.slice(start, end < 0 ? update.length - 1 : end);

	}


	describe("with a state", () => {

		function update(shape: Lazy<ResourceShape>, state: Resource): SPARQL {

			return encode(createScope(variable), [{
				request: { entry, shape, state },
				flake: createFlake(shape),
				resolve: vi.fn(),
				reject: vi.fn()
			}]);

		}


		it("retracts each owned edge in an arm of its own", async () => {

			const matches = retraction(update(Category, { code: "0001", featured: true }));

			// the type edge plus the eleven owned properties (`narrower` and `lower` are foreign, so they take no
			// arm), the two-way `broader` edge matching its directions as alternatives inside one arm

			expect(matches).not.toContain("optional {");
			expect(matches.match(/ union /g)).toHaveLength(12);

		});

	});

	describe("with a patch", () => {

		function update(shape: Lazy<ResourceShape>, patch: Patch): SPARQL {

			return encode(createScope(variable), [{
				request: { entry, shape, patch },
				flake: createFlake(shape),
				resolve: vi.fn(),
				reject: vi.fn()
			}]);

		}

		/**
		 * The `insert data` operation of the update, following the clearing one.
		 */
		function insertion(update: SPARQL): string {
			return update.slice(update.indexOf("insert data"));
		}


		it("retracts the edges of the stated members alone", async () => {

			const text = update(Category, { code: "0002", featured: null });

			expect(text).toContain(`<${toys.code}>`);
			expect(text).toContain(`<${toys.featured}>`);

			// neither the class of the entry nor any member the patch leaves out is touched

			expect(text).not.toContain(" a ?");
			expect(text).not.toContain(`<${toys.broader}>`);

		});

		it("retracts each stated member in an arm of its own", async () => {

			expect(retraction(update(Category, { code: "0002", featured: null })).match(/ union /g)).toHaveLength(1);

		});

		it("retracts a two-way link in both the directions it is stored in", async () => {

			const text = retraction(update(Category, { broader: `${base}categories/0002` }));

			expect(text).toContain(`<${toys.broader}>`);
			expect(text).toContain(`<${toys.narrower}>`);

		});

		it("retracts the embedded resources a stated member holds along with it", async () => {

			const text = retraction(update(Product, { reviews: null }));

			// the edge to each review and the edges each review owns in turn

			expect(text).toContain(`<${toys.reviews}>`);
			expect(text).toContain(`<${toys.rating}>`);

		});

		it("inserts the stated values and nothing for a deleted member", async () => {

			const inserted = insertion(update(Category, { code: "0002", featured: null }));

			expect(inserted).toContain("\"0002\"");
			expect(inserted).not.toContain(`<${toys.featured}>`);

		});

		it("inserts no class for the entry", async () => {

			expect(insertion(update(Category, { code: "0002" }))).not.toContain(`<${entry}> a `);

		});

		it("inserts a two-way link in both the directions it is stored in", async () => {

			const parent = `${base}categories/0002`;
			const inserted = insertion(update(Category, { broader: parent }));

			expect(inserted).toContain(`<${entry}> <${toys.broader}> <${parent}>`);
			expect(inserted).toContain(`<${parent}> <${toys.narrower}> <${entry}>`);

		});

		it.each([
			["null", null],
			["an empty array", []],
			["an empty object", {}],
			["an empty tag entry", { und: [] }]
		] as const)("inserts nothing for a patch deleting its only member as %s", async (_, absence) => {

			const text = update(Category, { featured: absence });

			expect(text).toContain(`<${toys.featured}>`);
			expect(text).not.toContain("insert");

		});

		it("emits nothing for a patch stating no member", async () => {

			const text = update(Category, { featured: undefined });

			expect(text).not.toContain("delete");
			expect(text).not.toContain("insert");

		});

		it("emits lowercase keywords", async () => {

			expect(update(Category, { code: "0002", featured: null })).not.toMatch(/\b(DELETE|INSERT|WHERE|DATA|UNION)\b/);

		});

	});

});
