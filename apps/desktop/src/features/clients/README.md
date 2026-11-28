# Client Management

## Purpose

Manage agency clients, contacts, brands, services,
subscriptions and social media accounts.

## Architecture

This feature follows a modular, feature-based architecture.

- components: Feature-specific UI components.
- constants: Options and feature configuration.
- hooks: Queries, mutations and feature state.
- mocks: Fictional development data.
- pages: Feature-level application screens.
- schemas: Runtime validation schemas.
- services: Data access abstraction.
- utils: Feature-specific helper functions.
- index.ts: Public feature exports.

## Shared Contracts

Import shared domain models from:

    @social-medea/shared-types

Do not duplicate shared entity definitions inside this feature.

## Dependency Rules

- Pages compose feature components.
- Components use hooks and shared UI components.
- Hooks coordinate data access through services.
- Services implement the data access abstraction.
- Services must not depend on React components.
- Schemas validate external and user-provided data.
- Shared UI components must not depend on this feature.
- Avoid circular dependencies.

## Data Access

Development initially uses fictional mock data.

The service abstraction will later connect to the
NestJS backend without requiring major UI changes.

Do not use localStorage as a permanent client database.

## UI Guidelines

- Compact desktop-oriented layout.
- Neutral color palette.
- Light and dark theme support.
- Icon-based actions with tooltips.
- Accessible forms and keyboard navigation.
- Consistent loading, empty and error states.
- Reuse existing shadcn/ui components.

## Security

- Never store integration credentials in renderer code.
- Backend authorization is mandatory.
- Enforce workspace isolation on the backend.
- Treat all external input as untrusted.
- Do not expose internal agency notes to portal users.

## Development Status

Feature structure initialized.

Client directory, forms, profiles and related
management functionality will be implemented
in subsequent development steps.
