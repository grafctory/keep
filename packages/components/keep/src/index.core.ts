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

import type { Optional } from "@grafctory/core";
import type { StoreScope } from "./index.js";


/**
 * Fills in the members a lookup scope leaves out from a store default scope.
 *
 * Each member the lookup states wins over the default. A member it leaves out or states as `undefined` takes the
 * default value. Stacked stores thus fill in from the outside in, each one only where the outer stores left a gap.
 *
 * @param scope The scope a lookup states, if any
 * @param defaults The default scope of the store serving the lookup
 *
 * @returns The scope the lookup is served under
 */
export function fill(scope: Optional<StoreScope>, defaults: StoreScope): StoreScope {
	return {
		...defaults,
		...Object.fromEntries(Object.entries(scope ?? {}).filter(([, value]) => value !== undefined))
	};
}
