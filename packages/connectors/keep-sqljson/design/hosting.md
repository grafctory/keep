---
title: SQL/JSON Connector Hosting
summary: What a @grafctory/keep-sqljson deployment costs to run, how stores share an instance and where it grows
description: |
  Hosting notes for the document-storage connector tracked as grafctory/keep#31: the monthly bill at the size it
  targets, what several stores on one instance share and give up, and the options a growing prototype has.
---

# Cost

Sized on a graph like the EC2U one, which carries a few million edges and serves a handful of users. A graph that size
is a few gigabytes on disk and fits entirely in the instance cache, so the bill is the instance floor and nothing
else, and doubling the edge count would leave that bill exactly where it stands today.

Cloud SQL Enterprise in `europe-west1`, zonal, no high availability, no commitment:

| Instance                             | Size  | vCPU | RAM | Disk | Total [$/m] |
|--------------------------------------|-------|------|-----|------|-------------|
| 1 vCPU / 3.75 GB, stopped off-hours  | 10 GB | $7   | $5  | $1   | **$13**     |
| 1 vCPU / 3.75 GB                     | 20 GB | $30  | $19 | $2   | **$52**     |
| 2 vCPU / 8 GB                        | 50 GB | $60  | $41 | $6   | **$107**    |

Start at 1 vCPU and move up only if query latency says so. Nothing here argues for high availability, which doubles
the bill, or for a committed use discount, which locks in a full year of spending on a deployment that may well
not outlive the commitment that was bought in order to make its running costs a little lower.

The first two rows are the same machine, sized at the Cloud SQL floor: a one-vCPU instance requires 3840 MB of
memory, so 3.75 GiB is as small as an instance gets. The first row is a development environment, and its saving comes
entirely from stopping the instance outside working hours, since Cloud SQL charges compute only while an instance
runs: eight hours a day across twenty-two working days bills 176 hours rather than 730, and the stopped hours cost
only the disk. Cheaper still is to skip the instance altogether, since a development database on the prototype
instance costs nothing extra and a container on a workstation costs nothing whatsoever.

Rates read from the Cloud Billing Catalog on 28 November 2026: $0.0413 per vCPU-hour, $0.007 per GiB-hour of memory,
and $0.115 per GiB-month of zonal Hyperdisk Balanced. Cloud SQL compute in Belgium is priced exactly as it is in
Iowa, so hosting in Europe costs nothing extra at this size, nor at any size above it.

# Stores per Instance

One instance hosts as many databases as wanted, and the floor above is charged per instance rather than per database.
Several stores, with their development and staging copies, therefore share one bill instead of multiplying it.

What they share also limits them. CPU, memory and disk are pooled, so carving an instance up does not add capacity to
it. Connections bind first: `max_connections` is derived from instance memory, which leaves the smaller tiers a modest
budget that every database draws on at once. PostgreSQL also forbids queries across databases, which is harmless
for self-contained stores but does make a database a boundary that nothing reaches over.

Prefer one database with a schema per store. The isolation of names and permissions is the same, the connection pool
is shared rather than divided, and queries across stores stay possible. Reach for a separate database only where a
store needs to be backed up, restored or dropped on its own, independently of everything beside it.

# Once the Prototype Grows

- **AlloyDB**: same connector, no code change. Its primary is highly available by default, so at around $267 a month
  it undercuts Cloud SQL with HA. Whether its columnar engine reaches a `jsonb` path at all, or wants a generated
  column put in front of it first, needs checking before anyone counts it as the answer to heavy faceting
- **Spanner**: a separate connector. It covers the same constructs and adds horizontal scale, external consistency and
  change streams, but its JSON functions, dialect and index model need an emitter of their own
