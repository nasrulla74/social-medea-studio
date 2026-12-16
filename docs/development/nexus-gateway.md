# Nexus Gateway: specialist discovery

`GET /api/v1/gateway/specialists` requires the regular Nexus bearer session and active membership in the workspace identified by `X-Workspace-Id`. It uses the existing workspace read permission. Responses are not cacheable. This is the application API, not a separate service or external service credential.

The standard success envelope contains `data.catalogVersion` (1) and `data.specialists`, a list of stable IDs, display names and focus descriptions. Every entry has `availability: "catalog-only"`. The result includes no client, user or workspace data and does not grant an execution permission. There is no agent invocation, connector access, provider request, or state change. A later invocation contract must explicitly define permissions, workspace and client boundaries, and approvals before enabling any operation.

After building the API with its workspace dependencies, use `node --test apps/api/gateway.test.cjs` from the repository root. The route test uses the real Nest request pipeline and synthetic authentication/membership providers; it does not need a live database, provider, or credentials.
