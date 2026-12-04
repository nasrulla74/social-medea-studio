# Backend Integration

## Architecture

- Electron desktop application
- React and TypeScript frontend
- NestJS REST API
- PostgreSQL 17
- Prisma ORM
- Shared TypeScript contracts
- Shared HTTP API client
- pnpm monorepo
- Docker and Coolify deployment configuration

## Implemented Modules

- Client management
- Contact management
- Brand management
- Social account management
- Service catalogue
- Service packages
- Client service assignments
- Client subscriptions

## Data Storage

PostgreSQL provides persistent storage for client
management and associated records.

The desktop application supports API and mock modes.

API mode does not automatically fall back to mock data.

## Local Development

Start PostgreSQL:

    docker compose -f infrastructure/docker/compose.dev.yml --env-file infrastructure/docker/.env up -d

Start API:

    pnpm --filter @social-medea/api run build
    pnpm --filter @social-medea/api run start

Start desktop:

    pnpm --dir apps/desktop run dev

## API

Base URL:

    http://127.0.0.1:3001/api/v1

Health endpoint:

    /api/v1/health

## Deployment

Dockerfile:

    apps/api/Dockerfile

Coolify Compose configuration:

    infrastructure/coolify/compose.yml

## Security

Development API access is restricted to local development.

Production authentication and workspace authorization
must be implemented before remote client operations.

PostgreSQL must not be publicly exposed.

## Pending Features

- User authentication
- Session and token management
- Role-based access control
- Workspace selection
- Remote API connections
- Production desktop connectivity
- Social platform OAuth
- Automated billing
- Database backup management
