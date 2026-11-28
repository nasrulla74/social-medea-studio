# Client Feature Foundation

## Overview

The Clients module provides the foundation for managing
agency clients and their associated business relationships.

## Architecture

- Feature-based frontend organization
- Shared TypeScript data contracts
- Zod request validation
- Service interface and mock service implementation
- TanStack Query for server-state management
- TanStack Table for directory rendering
- Reusable client UI components
- Workspace-scoped query keys
- Centralized cache invalidation

## Dependencies

- TanStack React Query 5.108.4
- TanStack React Table 9.3.1
- React Hook Form
- Zod
- Hook Form Resolvers

## Table Implementation

The directory uses the native TanStack Table v9 API.

- useTable
- tableFeatures
- Typed column helpers
- FlexRender
- Core-only table features
- CSS-controlled column widths

Pagination, filtering and sorting are handled by the
service layer rather than duplicated in the table.

## Implemented Functionality

- Client directory
- Client statistics
- Status card filtering
- Pagination
- Page-size selection
- Data refresh
- Client avatar fallback
- Client status indicators
- Loading, error and empty states
- Light and dark theme support
- Sidebar navigation integration

## Mock Dataset

- 30 total clients
- 27 non-archived clients
- 18 active clients
- 4 onboarding clients
- 2 clients on hold
- 27 brands
- 54 social accounts
- 18 active client services

Mock data is temporary and does not persist between
application sessions.

## Automated Validation

| Test suite | Checks |
| --- | ---: |
| Validation schemas | 23 |
| Mock data | 17 |
| Client services | 35 |
| Query configuration | 22 |
| Client hooks | 20 |
| Reusable components | 16 |
| Directory rendering | 12 |
| Total | 145 |

Additional validation:

- TypeScript compilation
- ESLint
- Production compilation
- Manual interactive testing
- Light and dark theme testing
- Git whitespace validation

## Known Limitations

- No persistent database integration
- No production API integration
- Client creation and editing interfaces are pending
- Advanced search and filtering are pending
- Directory state resets when leaving the module
- Directory rendering tests are static rendering tests
- Total statistics include archived clients, while the
  default directory excludes them

## Performance

The production renderer bundle is approximately 544.18 kB
minified and 171.04 kB gzip.

Vite reports a non-blocking chunk size warning.

Future optimization should introduce lazy-loaded feature
modules and appropriate code splitting rather than simply
increasing the warning threshold.

## Next Milestones

- Client directory interface improvements
- Search, filtering and sorting
- Client creation and editing
- Client profiles
- Contact management
- Services and subscriptions
- Social account management
- Backend and database integration
