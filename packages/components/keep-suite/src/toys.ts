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
 * Toy catalogue sample dataset.
 *
 * Provides the resource shapes and sample data used by the conformance suite to test store implementations. The
 * dataset stays small while covering cardinality variants, data types, structural patterns and query operations.
 *
 * The dataset contains **62 products**, **11 categories** and **5 vendors**. A small **media** pool of image and video
 * resources fills the `media` gallery of a single product, leaving every other product without media.
 *
 * **Categories**
 *
 * 11 categories organised in a three-level hierarchy with uneven depth. Four root categories branch into subcategories,
 * with some branches reaching depth 3 and others stopping at depth 1 or 2. A few categories also match concepts in
 * external vocabularies, so their links point to resources outside the dataset that no shape describes.
 *
 * @module toys
 */

import { boolean } from "@grafctory/blue/boolean";
import { dictionary } from "@grafctory/blue/dictionary";
import { byte, decimal, integer } from "@grafctory/blue/number";
import { reference } from "@grafctory/blue/reference";
import {
	id,
	multiple,
	nonempty,
	optional,
	property,
	required,
	resource,
	type ResourceShape,
	type
} from "@grafctory/blue/resource";
import {
	date,
	duration,
	email,
	instant,
	markdown,
	phone,
	string,
	text,
	time,
	timestamp,
	url,
	year
} from "@grafctory/blue/string";
import { union } from "@grafctory/blue/union";
import { isNumber, type Lazy, type Optional } from "@grafctory/core";
import { createNamespace } from "@grafctory/core/resource";
import type { Trace } from "@grafctory/core/trace";
import { rdfs } from "@grafctory/trio";


export { catalogues, collections, identify, clone } from "./toys.core.js";


/**
 * Base URL for the toys sample dataset.
 */
export const base = "https://data.example.net/";

/**
 * Namespace for domain-specific terms in the toy catalogue.
 */
export const toys = createNamespace(`${base}toys#`, [

	// Classes

	"Entity",
	"Resource",
	"Collection",
	"Category",
	"Vendor",
	"PostalAddress",
	"Place",
	"Product",
	"Image",
	"Video",
	"Review",

	// Resource

	"created",
	"updated",

	// Shared

	"code",
	"name",
	"title",
	"description",
	"homepage",

	// Category

	"featured",
	"broader",
	"narrower",
	"upper",
	"match",

	// Vendor

	"email",
	"founded",
	"opens",
	"address",
	"contacts",
	"products",
	"aliases",
	"score",
	"certified",
	"audited",
	"origin",
	"tagline",

	// PostalAddress

	"street",
	"city",
	"zip",
	"country",

	// Place

	"latitude",
	"longitude",
	"opened",

	// Product

	"sku",
	"documents",
	"launched",
	"warranty",
	"condition",
	"price",
	"change",
	"discount",
	"stock",
	"keywords",
	"reviews",
	"vendor",
	"category",
	"categories",
	"product",

	// Review

	"author",
	"posted",
	"rating",
	"content",

	// Media

	"media",
	"url",
	"width",
	"height",
	"duration",
	"subject",
	"caption"

]);


/**
 * Supported content languages.
 */
export const languages = [
	"en", "de", "fr", "it"
] as const;


////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

/**
 * Shared localised labelling for all resources.
 *
 * Provides a multilingual single-line plain-text `label` and a multilingual Markdown `comment`, both constrained to
 * {@link languages}, with `label` also admitting the language-neutral `und` tag.
 */
export function Entity() {

	return resource({

		space: toys,
		class: toys.Entity

	}, {

		label: required(dictionary(text({

			minLength: 1,
			maxLength: 80

		}), {

			uniqueLang: true,
			languageIn: ["und", ...languages]

		}), {

			forward: rdfs.label

		}),

		comment: optional(dictionary(markdown({

			minLength: 10,
			maxLength: 500

		}), {

			uniqueLang: true,
			languageIn: languages

		}), {

			forward: rdfs.comment

		})

	});

}

/**
 * Collection holding the resources of a given entity type as its members.
 *
 * @param member - The resource shape factory for collection members
 */
export function Catalogue<M extends Lazy<ResourceShape>>(member: M) {

	return resource(Resource, {

		class: toys.Collection

	}, {

		members: multiple(reference(member), { forward: rdfs.member })

	});

}


////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

/**
 * Collection endpoint for all {@link Resource} instances.
 *
 * Members anchor on the supertype class {@link Resource}, so the collection spans every `Resource` subtype
 * ({@link Category}, {@link Vendor}, {@link Product}, {@link Image}, {@link Video}) and exercises subtype matching.
 */
export function Resources() {

	return resource(Catalogue(Resource), {

		class: toys.Collection

	}, {

		label: required(dictionary(text(), {

			uniqueLang: true,
			languageIn: languages

		}))

	});

}

/**
 * Base shape for all domain resources.
 *
 * Provides identity, type classification, and audit timestamps.
 */
export function Resource() {

	return resource(Entity, {

		class: toys.Resource

	}, {

		id: id(),
		type: type(),

		created: required(timestamp, { hidden: true }),
		updated: optional(timestamp, { hidden: true })

	});

}


////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

/**
 * Collection endpoint for {@link Category} resources.
 */
export function Categories() {

	return resource(Catalogue(Category), {

		class: toys.Collection

	}, {

		label: required(dictionary(text(), {

			uniqueLang: true,
			languageIn: languages

		}))

	});

}

/**
 * Hierarchical product classification with localised labels.
 *
 * The `broader` link to the parent category also writes the inverse `narrower` link. The foreign `narrower` property
 * exposes it as a read-only view. The `upper` link writes no inverse. The foreign `lower` property reads it backwards
 * instead, and lists on each category the children whose `upper` link names it.
 *
 * The `matches` link declares no target shape. It accepts any absolute IRI, inside or outside the dataset, and is
 * always retrieved as bare references, since no shape describes the resources they identify.
 */
export function Category() {

	return resource(Resource, {

		class: toys.Category,

		pattern: "/categories/{code}"

	}, {

		label: required(dictionary(text(), {

			uniqueLang: true

		})),
		comment: optional(dictionary(markdown(), {

			uniqueLang: true

		})),

		featured: required(boolean),

		code: required(string({ pattern: /^\d{4}$/ })),
		title: required(dictionary(text(), {

			uniqueLang: true,
			languageIn: languages

		})),
		description: optional(dictionary(markdown({

			minLength: 10,
			maxLength: 500

		}), {

			uniqueLang: true,
			languageIn: languages

		})),

		// bidirectional linking

		broader: optional(reference(Category), { forward: toys.broader, reverse: toys.narrower }),
		narrower: multiple(reference(Category), { foreign: true }),

		// monodirectional linking

		upper: optional(reference(Category)),
		lower: multiple(reference(Category), { foreign: true, reverse: toys.upper }),

		// untargeted linking

		matches: multiple(reference(), { forward: toys.match })

	});

}


////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

/**
 * Collection endpoint for {@link Vendor} resources.
 */
export function Vendors() {

	return resource(Catalogue(Vendor), {

		class: toys.Collection

	}, {

		label: required(dictionary(text(), {

			uniqueLang: true,
			languageIn: languages

		}))

	});

}

/**
 * Product suppliers with contact information and certification records.
 *
 * The foreign, captive `products` property lists the products referencing the vendor and deletes them with it.
 */
export function Vendor() {

	return resource(Resource, {

		class: toys.Vendor,

		pattern: "/vendors/{code}"

	}, {

		label: required(dictionary(text({

			minLength: 1,
			maxLength: 80

		}), {

			uniqueLang: true,
			languageIn: ["und", ...languages]

		})),

		code: required(string({ pattern: /^\d{4}$/ })),
		name: required(string({ minLength: 1, maxLength: 200 })),
		aliases: multiple(string),

		email: required(email),
		homepage: required(url),

		founded: optional(year),
		opens: optional(time),

		score: optional(Score),
		certified: optional(Certified),
		audited: optional(union(boolean, date)),
		origin: optional(Origin),
		tagline: optional(Tagline),

		address: optional(Address),
		contacts: multiple(Contacts),

		products: multiple(reference(Product), { foreign: true, captive: true })

	});

}

/**
 * Rating union for `Vendor.score`: a bounded decimal rating or a letter-grade string.
 *
 * The decimal and string variants differ in storage class, so a stored value singles out its branch by datatype (§3.3).
 */
export function Score() {

	return union(
		decimal({ minInclusive: 0, maxInclusive: 5 }),
		string({ pattern: /^[A-F]$/ })
	);

}

/**
 * Certification union for `Vendor.certified`: a boolean flag, a decimal rating, a letter-grade string or a gYear.
 *
 * Spans the `xsd:boolean`, `numeric` and `xsd:string` tiers of the §5.7.5 sort order: a gYear is not a processing
 * type, so it ranks as an opaque `xsd:string` (§3). The grade pattern keeps the string variant lexically disjoint
 * from the gYear variant, so every value singles out exactly one branch (§3.3).
 */
export function Certified() {

	return union(
		boolean,
		decimal({ minInclusive: 0, maxInclusive: 5 }),
		string({ pattern: /^[A-F]$/ }),
		year
	);

}

/**
 * Provenance union for `Vendor.origin`: a localised region name or a geolocated {@link Place}.
 *
 * The text variant is told apart from the node variant by wire form, a dictionary matching it and no other variant
 * (§3.1). The property is retrieved through the keyed union form (§5.5): an atomic alternative returns the region name
 * as its coalesced label, and a locale alternative returns it as a dictionary. The text variant admits `und` entries,
 * for region names with no determinate language, coalesced only under a priority naming `und` (§6.2).
 */
export function Origin() {

	return union(
		dictionary(text(), {

			uniqueLang: true,
			languageIn: ["und", ...languages]

		}),
		Place
	);

}

/**
 * Tagline union for `Vendor.tagline`: a plain string or a localised text.
 *
 * A two-natured property, after the §4.3 modelling of content with or without a localised form: a vendor carries a
 * single untranslated slogan or its translations. The string and text variants are told apart by wire form, a plain
 * string matching the string variant and a dictionary the text variant (§3.1). An atomic alternative returns either
 * slogan as a plain string, the localised one as its coalesced label (§3.2). A locale alternative returns only the
 * localised slogans, as dictionaries (§5.5). The text variant admits `und` entries of its own, which stay text: an
 * undetermined slogan is never read back as a plain string, and is coalesced only under a priority naming `und` (§6.2).
 */
export function Tagline() {

	return union(
		string({ minLength: 1, maxLength: 100 }),
		dictionary(text({

			minLength: 1,
			maxLength: 100

		}), {

			uniqueLang: true,
			languageIn: ["und", ...languages]

		})
	);

}

/**
 * Location union for `Vendor.address`: a plain string, a {@link PostalAddress} or a {@link Place}.
 *
 * The string variant differs in storage class from the two node variants. The node variants differ from each other in
 * structure. A stored value thus singles out its branch by datatype or by structure (§3.3).
 */
export function Address() {

	return union(
		string({ maxLength: 500 }),
		PostalAddress,
		Place
	);

}

/**
 * Structured postal address for vendor locations.
 *
 * Embedded variant of the `Vendor.address` and `Vendor.contacts` unions, disjoint in structure from its sibling
 * {@link Place} variant, which carries geographic coordinates rather than a street address.
 */
export function PostalAddress() {

	return resource(Entity, {

		class: toys.PostalAddress

	}, {

		label: required(dictionary(text({

			minLength: 1,
			maxLength: 80

		}), {

			uniqueLang: true,
			languageIn: ["und", ...languages]

		})),

		street: required(string({ maxLength: 200 })),
		city: required(string({ maxLength: 100 })),
		zip: required(string({ maxLength: 20 })),
		country: required(string({ maxLength: 100 }))

	});

}

/**
 * Geolocated place for vendor locations, after the schema.org `Place` modelling.
 *
 * Embedded variant of the `Vendor.address`, `Vendor.contacts` and `Vendor.origin` unions, disjoint in structure from
 * its sibling {@link PostalAddress} variant, which carries a street address rather than coordinates.
 */
export function Place() {

	return resource(Entity, {

		class: toys.Place

	}, {

		label: required(dictionary(text({

			minLength: 1,
			maxLength: 80

		}), {

			uniqueLang: true,
			languageIn: ["und", ...languages]

		})),

		latitude: required(decimal({ minInclusive: -90, maxInclusive: 90 })),
		longitude: required(decimal({ minInclusive: -180, maxInclusive: 180 })),

		opened: optional(date)

	});

}

/**
 * Contact union for `Vendor.contacts`: an `email` or `phone` string, a {@link PostalAddress} or a {@link Place}.
 *
 * The email and phone variants share the string storage class but carry disjoint patterns. The two node variants
 * differ in structure. Each value thus singles out exactly one branch, by pattern or by structure (§3.3).
 */
export function Contacts() {

	return union(
		email,
		phone,
		PostalAddress,
		Place
	);

}


////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

/**
 * Collection endpoint for {@link Product} resources.
 */
export function Products() {

	return resource(Catalogue(Product), {

		class: toys.Collection

	}, {

		label: required(dictionary(text(), {

			uniqueLang: true,
			languageIn: languages

		}))

	});

}

/**
 * Purchasable item with pricing, inventory, and media.
 *
 * Includes structured `reviews`, a required {@link Vendor} reference, and repeatable {@link Category} classifications.
 * A `discount` is always smaller than the `price` it reduces, a rule binding two members that no single one can state.
 */
export function Product() {

	return resource(Resource, {

		class: toys.Product,

		pattern: "/products/{sku}",

		validators: [discounted]

	}, {

		label: required(dictionary(text(), {

			uniqueLang: true

		})),
		comment: optional(dictionary(markdown(), {

			uniqueLang: true

		})),

		sku: required(string({ pattern: /^[A-Z0-9-]+$/ })),
		name: required(dictionary(text({

			minLength: 1,
			maxLength: 200

		}), {

			uniqueLang: true,
			languageIn: languages

		})),
		description: optional(dictionary(markdown({

			minLength: 10,
			maxLength: 2000

		}), {

			uniqueLang: true,
			languageIn: languages

		})),
		keywords: multiple(dictionary(text(), {

			languageIn: languages

		})),

		homepage: optional(url),
		launched: optional(date),
		warranty: optional(duration),
		documents: property(url, { minCount: 1, maxCount: 5 }),

		condition: required(string({ in: ["new", "used", "refurbished"] })),
		price: required(decimal({ minExclusive: 0 })),
		change: optional(decimal),
		discount: optional(decimal({ maxExclusive: 0 })),
		stock: required(integer), // 0: not available; < 0: more coming

		vendor: required(reference(Vendor), { forward: toys.vendor, reverse: toys.products }),
		categories: nonempty(reference(Category)),

		media: multiple(Media, { captive: true }),
		reviews: multiple(Review)

	});

}

/**
 * Media union for `Product.media`: a captive {@link Image} or {@link Video} reference.
 *
 * Both variants are references and share a storage class. Their IRI patterns are disjoint, so a stored reference
 * singles out its branch by matching its identifier against the pattern of each variant (§3.3).
 *
 * The {@link Product} `media` property marks both captive, so they are deleted with the owning product.
 */
export function Media() {

	return union(
		reference(Image),
		reference(Video)
	);

}

/**
 * Image media resource.
 *
 * A reference variant of the {@link Product} `media` gallery union, told apart from its sibling {@link Video} variant
 * by a disjoint IRI `pattern` (`/media/images/{code}` versus `/media/videos/{code}`).
 *
 * Its `subject` reaches a {@link Product}, while `Video.subject` reaches a {@link Category} under the same predicate.
 */
export function Image() {

	return resource(Resource, {

		class: toys.Image,

		pattern: "/media/images/{code}"

	}, {

		label: required(dictionary(text({

			minLength: 1,
			maxLength: 80

		}), {

			uniqueLang: true,
			languageIn: ["und", ...languages]

		})),

		url: required(url),
		width: required(integer),
		height: required(integer),

		// `caption` is a plain string here but a localised text on the sibling Video variant, so the `media.caption`
		// path across the Media union reaches a mixed `[string, dictionary]` range (see the blue `Range` note)

		caption: optional(string({ maxLength: 200 })),
		subject: optional(reference(Product))

	});

}

/**
 * Video media resource.
 *
 * A reference variant of the {@link Product} `media` gallery union, told apart from its sibling {@link Image} variant
 * by a disjoint IRI `pattern` (`/media/videos/{code}` versus `/media/images/{code}`).
 *
 * Its `subject` reaches a {@link Category}, while `Image.subject` reaches a {@link Product} under the same predicate.
 */
export function Video() {

	return resource(Resource, {

		class: toys.Video,

		pattern: "/media/videos/{code}"

	}, {

		label: required(dictionary(text({

			minLength: 1,
			maxLength: 80

		}), {

			uniqueLang: true,
			languageIn: ["und", ...languages]

		})),

		url: required(url),
		duration: required(duration),

		// localised counterpart of the plain-string `Image.caption`, so `media.caption` reaches both kinds

		caption: optional(dictionary(text(), {

			uniqueLang: true,
			languageIn: languages

		})),
		subject: optional(reference(Category))

	});

}

/**
 * Individual product review with timestamped content.
 *
 * Embedded resource within {@link Product} capturing author, rating, and localised Markdown review content.
 */
export function Review() {

	return resource(Entity, {

		class: toys.Review

	}, {

		label: required(dictionary(text({

			minLength: 1,
			maxLength: 80

		}), {

			uniqueLang: true,
			languageIn: ["und", ...languages]

		})),

		comment: optional(dictionary(markdown(), {

			uniqueLang: true

		})),

		author: required(string({ minLength: 1, maxLength: 100 })),
		posted: required(instant),

		rating: required(byte({ minInclusive: 1, maxInclusive: 5 })),
		content: required(dictionary(markdown({

			minLength: 10,
			maxLength: 5000

		}), {

			uniqueLang: true,
			languageIn: languages

		}))

	});

}


////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

/**
 * Checks that the discount of a product, where it states one, leaves a positive price.
 */
function discounted(product: { readonly [member: string]: unknown }): Optional<Trace> {

	return !isNumber(product.price) || !isNumber(product.discount) || product.price+product.discount > 0 ? undefined
		: ["expected discount below price"];

}
