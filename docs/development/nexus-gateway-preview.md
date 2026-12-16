# Synthetic specialist preview (v1)

`POST /api/v1/gateway/preview` is an isolated synthetic-test route, not a live integration. It reuses authenticated active workspace membership and the existing read permission. The fixture ACL separately checks the exact workspace, user and synthetic client tuple before any adapter runs. Team assignment is not an ACL. No auth role implicitly grants client access. The preview handler does not touch the client directory or database, accept arbitrary invoice data or call any provider, connector or external network. It cannot post, approve, export or persist anything. When the test route is enabled, the normal request guard validates session and workspace membership. When disabled, the route returns 404 before parsing or auth lookups.

The route is disabled by default, and the preview remains disabled outside `NODE_ENV=test` even with `NEXUS_SYNTHETIC_PREVIEW_ENABLED=true`. Do not set these variables on any real environment. Code-owned synthetic grants only: `fixture-user-a` and `fixture-user-b` are distinct equal-role users of `fixture-workspace`, with access only to `fixture-client-a` and `fixture-client-b` respectively. Fixture identities and tokens are injected by the isolated HTTP test, not added to a real auth system. Unknown properties and all non-enumerated values fail validation without being echoed. The preview accepts at most 2 KiB of uncompressed JSON. Parser failures return a generic error without reflecting submitted bytes. Case and trailing slash aliases follow the same rule.

Synthetic request from authorized user A:

```json
{"version":1,"mode":"synthetic","specialist":"accountant","capability":"invoice-reconciliation","client":"fixture-client-a","scenario":"partial"}
```

Successful response (integer minor units; no random ID or time):

```json
{"success":true,"data":{"version":1,"mode":"synthetic","specialist":"accountant","capability":"invoice-reconciliation","status":"review-required","amounts":{"currency":"MVR","invoiceMinor":10000,"paymentMinor":7500,"differenceMinor":2500},"findings":["PARTIAL_PAYMENT"],"unresolvedIssues":["REMAINING_BALANCE"]}}
```

A strict runtime response validator checks the exact response fields, findings, and balance arithmetic before returning. Exact repeats produce identical responses without persistent idempotency keys or state changes. `matched` uses the same invoice with full payment. `invalid` exercises a rejected immutable fixture and a sanitized 422, with no error details or input in the response. The other six roles have no preview adapter. The shared capability and adapter types grant no permissions.

In a clean isolated development environment with approved Node 24/pnpm 10.34.9, locked packages and pinned Prisma engine inputs:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm --filter @social-medea/shared-types run build
pnpm --filter @social-medea/database run build
pnpm --filter @social-medea/api run typecheck
pnpm --filter @social-medea/api run build
node --test apps/api/gateway.test.cjs apps/api/gateway-preview.test.cjs
```

The HTTP tests use synthetic auth/membership providers with the real Nest guard and interceptor on loopback. They do not require a running database or a production connection. Do not start the full application or production integrations to run these route tests.

## Additive v1 fixtures

- **Accountant overpayment:** `scenario: "overpaid"` models a 10000-minor-unit invoice and a 12500-minor-unit payment. The preview reports a zero remaining `differenceMinor`, `excessMinor: 2500`, `OVERPAYMENT` and `UNALLOCATED_EXCESS`. It does not allocate the excess, recommend a real posting or write any record. The existing matched and partial contracts are unchanged. A negative-payment fixture still fails runtime response validation with a generic 422.
- **Researcher:** The same read-only test route accepts the request below. Its two immutable fictional source summaries are identified by `sourceVersion: 1` and fixed source IDs. The response cites the fictional report for the observation and the fictional scope note for the unresolved replication issue. This is a closed test fixture, not a source lookup or an evidence claim about a real organization. Unknown versions, scenarios, capabilities, extra fields and free text are rejected. Repeats return identical values; both specialist adapters use the same isolated synthetic grants.

```json
{"version":1,"mode":"synthetic","specialist":"researcher","capability":"research-summary","client":"fixture-client-a","scenario":"fictional-pilot-review","sourceVersion":1}
```
