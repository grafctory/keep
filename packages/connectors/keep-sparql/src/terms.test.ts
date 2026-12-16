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

import { instant, string, timestamp } from "@grafctory/blue/string";
import { eager } from "@grafctory/blue/value";
import { xsd } from "@grafctory/core/datatype";
import { typed } from "@grafctory/trio";
import { describe, expect, it } from "vitest";
import { termToValue } from "./terms.js";


describe("termToValue", () => {

	describe("with a date and time a backend hands back in a shorter form", () => {

		const read = (text: string, shape: Parameters<typeof termToValue>[1]) =>
			termToValue(typed(text, xsd.dateTime), eager(shape));

		it.each([
			["2026-12-16T15:25:24.76Z", "2026-12-16T15:25:24.760Z"],
			["2026-12-16T15:25:24.7Z", "2026-12-16T15:25:24.700Z"],
			["2026-12-16T15:25:27Z", "2026-12-16T15:25:27.000Z"]
		])("restores the milliseconds a timestamp requires in %s", async (stored, expected) => {

			expect(read(stored, timestamp())).toBe(expected);

		});

		it("leaves a timestamp already stating its milliseconds as it stands", async () => {

			expect(read("2026-12-16T15:25:24.123Z", timestamp())).toBe("2026-12-16T15:25:24.123Z");

		});

		it.each([
			"2026-12-16T15:25:24.76Z",
			"2026-12-16T15:25:27Z",
			"2026-12-16T15:25:27+01:00"
		])("leaves %s as it stands where the shape admits it", async stored => {

			expect(read(stored, instant())).toBe(stored);

		});

		it("leaves a value as it stands where restoring the milliseconds wouldn't satisfy the shape", async () => {

			expect(read("2026-12-16T15:25:27+01:00", timestamp())).toBe("2026-12-16T15:25:27+01:00");

		});

		it("leaves a value as it stands where the shape states no pattern", async () => {

			expect(read("2026-12-16T15:25:27Z", string())).toBe("2026-12-16T15:25:27Z");

		});

		it("leaves a value of another datatype as it stands", async () => {

			const shape = eager(string({ pattern: "^\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$" }));

			expect(termToValue(typed("15:25:27Z", xsd.string), shape)).toBe("15:25:27Z");

		});

	});

});
