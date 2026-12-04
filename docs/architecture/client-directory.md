# Client Directory

## Implementation

- Compact responsive client management workspace.
- Client statistics and status filtering.
- TanStack Table v9.
- Sticky table headers and pinned columns.
- Row selection and configurable column visibility.
- Pagination and automatic page correction.
- Archive and restore operations.
- Operation notifications and offline handling.
- Light, dark and system theme support.
- Persistent sidebar and column preferences.
- Semantic theme tokens.

## Validation

- 177 legacy automated tests.
- 224 Vitest automated tests.
- 401 passing tests at the latest full regression checkpoint.
- Subsequent combined UI refinements validated through
  TypeScript, ESLint and manual verification.

## Deferred improvements

- Additional theme-specific regression tests.
- Notification color token refinements.
- Theme preference hardening.
- Renderer bundle optimization.

## Current limitations

- Client data is provided by an in-memory mock service.
- PostgreSQL and API integration are pending.
- Client creation, editing and profile interfaces are pending.
- Advanced search, filtering and sorting are pending.
