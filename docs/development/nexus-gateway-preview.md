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

A strict runtime response validator checks the exact response fields, findings, and balance arithmetic before returning. Exact repeats produce identical responses without persistent idempotency keys or state changes. `matched` uses the same invoice with full payment. `invalid` exercises a rejected immutable fixture and a sanitized 422, with no error details or input in the response. Other roles remain catalog-only. The shared capability and adapter types grant no permissions and enable no additional adapter.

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
