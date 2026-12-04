# Social Medea Studio — Coolify Deployment

## Deployment source

Repository: social-medea-studio

Build method: Docker Compose

Compose file:
infrastructure/coolify/compose.yml

## Services

- postgres: PostgreSQL 17
- migrate: Prisma database migrations
- api: NestJS REST API

## Environment variables

- POSTGRES_PASSWORD
- DATABASE_URL

Use a strong random database password.

Generate a URL-safe hexadecimal password using:

    openssl rand -hex 32

Use the same password in DATABASE_URL.

## Networking

- PostgreSQL must not have a public port.
- API internal port: 3001
- Configure HTTPS using the Coolify reverse proxy.

## Health endpoint

/api/v1/health

## Database persistence

PostgreSQL uses the postgres_data volume.

Configure regular off-site database backups before
storing production data.

## Security

Development API access must remain disabled.

Production authentication must be implemented before
enabling remote client management.

Do not expose the development API through a reverse proxy.

## Database migrations

The migrate service applies committed Prisma migrations
before the API starts.

Do not run prisma migrate dev in production.

## Deployment status

Infrastructure preparation only.

Production authentication and authorization are pending.
