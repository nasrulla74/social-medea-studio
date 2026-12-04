-- CreateEnum
CREATE TYPE "WorkspaceRole" AS ENUM ('owner', 'admin', 'manager', 'member', 'viewer');

-- CreateEnum
CREATE TYPE "ClientStatus" AS ENUM ('lead', 'onboarding', 'active', 'on_hold', 'inactive', 'archived');

-- CreateEnum
CREATE TYPE "ClientType" AS ENUM ('individual', 'business', 'organization', 'government', 'nonprofit', 'other');

-- CreateEnum
CREATE TYPE "BrandStatus" AS ENUM ('draft', 'active', 'inactive', 'archived');

-- CreateEnum
CREATE TYPE "SocialPlatform" AS ENUM ('facebook', 'instagram', 'tiktok', 'youtube', 'linkedin', 'x', 'threads', 'pinterest', 'snapchat', 'bluesky', 'mastodon', 'reddit', 'telegram', 'whatsapp', 'viber', 'discord', 'google_business', 'tumblr', 'nostr', 'other');

-- CreateEnum
CREATE TYPE "SocialAccountType" AS ENUM ('personal', 'business', 'creator', 'organization', 'page', 'channel', 'group', 'community', 'bot', 'other');

-- CreateEnum
CREATE TYPE "SocialProvider" AS ENUM ('direct_api', 'postiz', 'custom', 'manual');

-- CreateEnum
CREATE TYPE "SocialConnectionStatus" AS ENUM ('not_connected', 'pending', 'connected', 'expired', 'revoked', 'error', 'disconnected');

-- CreateEnum
CREATE TYPE "BillingCycle" AS ENUM ('one_time', 'weekly', 'monthly', 'quarterly', 'semi_annually', 'annually');

-- CreateTable
CREATE TABLE "workspaces" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "currencyCode" VARCHAR(3) NOT NULL DEFAULT 'MVR',
    "timezone" TEXT NOT NULL DEFAULT 'Indian/Maldives',
    "languageCode" TEXT NOT NULL DEFAULT 'en',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "avatarUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_memberships" (
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "WorkspaceRole" NOT NULL DEFAULT 'member',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspace_memberships_pkey" PRIMARY KEY ("workspaceId","userId")
);

-- CreateTable
CREATE TABLE "workspace_counters" (
    "workspaceId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspace_counters_pkey" PRIMARY KEY ("workspaceId","key")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legalName" TEXT,
    "logoUrl" TEXT,
    "type" "ClientType" NOT NULL DEFAULT 'business',
    "industry" TEXT,
    "status" "ClientStatus" NOT NULL DEFAULT 'lead',
    "registrationNumber" TEXT,
    "taxNumber" TEXT,
    "description" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "address" JSONB,
    "countryCode" VARCHAR(2),
    "currencyCode" VARCHAR(3) NOT NULL DEFAULT 'MVR',
    "timezone" TEXT NOT NULL DEFAULT 'Indian/Maldives',
    "languageCode" TEXT NOT NULL DEFAULT 'en',
    "accountManagerId" TEXT,
    "onboardingDate" DATE,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedBy" TEXT,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_contacts" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT,
    "jobTitle" TEXT,
    "department" TEXT,
    "roles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "email" TEXT,
    "phone" TEXT,
    "mobile" TEXT,
    "whatsapp" TEXT,
    "viber" TEXT,
    "telegram" TEXT,
    "preferredChannel" TEXT,
    "languageCode" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedBy" TEXT,

    CONSTRAINT "client_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brands" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tagline" TEXT,
    "description" TEXT,
    "industry" TEXT,
    "status" "BrandStatus" NOT NULL DEFAULT 'draft',
    "website" TEXT,
    "mission" TEXT,
    "vision" TEXT,
    "values" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "visualIdentity" JSONB,
    "voice" JSONB,
    "audiences" JSONB NOT NULL DEFAULT '[]',
    "contentGuidelines" JSONB,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedBy" TEXT,

    CONSTRAINT "brands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_accounts" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "accountType" "SocialAccountType" NOT NULL,
    "platformAccountId" TEXT,
    "displayName" TEXT NOT NULL,
    "username" TEXT,
    "profileUrl" TEXT,
    "avatarUrl" TEXT,
    "provider" "SocialProvider" NOT NULL DEFAULT 'manual',
    "connectionStatus" "SocialConnectionStatus" NOT NULL DEFAULT 'not_connected',
    "connectedAt" TIMESTAMP(3),
    "disconnectedAt" TIMESTAMP(3),
    "authorizationExpiresAt" TIMESTAMP(3),
    "lastVerifiedAt" TIMESTAMP(3),
    "lastSuccessfulSyncAt" TIMESTAMP(3),
    "requiresReauthorization" BOOLEAN NOT NULL DEFAULT false,
    "lastErrorCode" TEXT,
    "capabilities" JSONB NOT NULL DEFAULT '{}',
    "stats" JSONB,
    "timezone" TEXT,
    "publishingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "requiresApproval" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedBy" TEXT,

    CONSTRAINT "social_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "services" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "defaultPrice" DECIMAL(18,2),
    "currencyCode" VARCHAR(3),
    "billingCycle" "BillingCycle" NOT NULL DEFAULT 'monthly',
    "deliverables" JSONB NOT NULL DEFAULT '[]',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedBy" TEXT,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_packages" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(18,2) NOT NULL,
    "currencyCode" VARCHAR(3) NOT NULL,
    "billingCycle" "BillingCycle" NOT NULL DEFAULT 'monthly',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedBy" TEXT,

    CONSTRAINT "service_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_package_items" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "deliverables" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "service_package_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_subscriptions" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "price" DECIMAL(18,2) NOT NULL,
    "currencyCode" VARCHAR(3) NOT NULL,
    "billingCycle" "BillingCycle" NOT NULL DEFAULT 'monthly',
    "startDate" DATE,
    "endDate" DATE,
    "currentPeriodStart" DATE,
    "currentPeriodEnd" DATE,
    "nextBillingDate" DATE,
    "cancelledAt" TIMESTAMP(3),
    "autoRenew" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedBy" TEXT,

    CONSTRAINT "client_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_services" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "brandId" TEXT,
    "serviceId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "price" DECIMAL(18,2) NOT NULL,
    "currencyCode" VARCHAR(3) NOT NULL,
    "billingCycle" "BillingCycle" NOT NULL DEFAULT 'monthly',
    "startDate" DATE,
    "endDate" DATE,
    "autoRenew" BOOLEAN NOT NULL DEFAULT false,
    "deliverables" JSONB NOT NULL DEFAULT '[]',
    "assignedTo" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedBy" TEXT,

    CONSTRAINT "client_services_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "workspaces_slug_key" ON "workspaces"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "workspace_memberships_userId_idx" ON "workspace_memberships"("userId");

-- CreateIndex
CREATE INDEX "clients_workspaceId_status_idx" ON "clients"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "clients_workspaceId_name_idx" ON "clients"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "clients_workspaceId_industry_idx" ON "clients"("workspaceId", "industry");

-- CreateIndex
CREATE INDEX "clients_workspaceId_accountManagerId_idx" ON "clients"("workspaceId", "accountManagerId");

-- CreateIndex
CREATE INDEX "clients_workspaceId_archivedAt_idx" ON "clients"("workspaceId", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "clients_workspaceId_id_key" ON "clients"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "clients_workspaceId_code_key" ON "clients"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "client_contacts_workspaceId_clientId_archivedAt_idx" ON "client_contacts"("workspaceId", "clientId", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "client_contacts_workspaceId_id_key" ON "client_contacts"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "brands_workspaceId_clientId_archivedAt_idx" ON "brands"("workspaceId", "clientId", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "brands_workspaceId_id_key" ON "brands"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "brands_workspaceId_clientId_id_key" ON "brands"("workspaceId", "clientId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "brands_workspaceId_code_key" ON "brands"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "social_accounts_workspaceId_clientId_archivedAt_idx" ON "social_accounts"("workspaceId", "clientId", "archivedAt");

-- CreateIndex
CREATE INDEX "social_accounts_workspaceId_brandId_idx" ON "social_accounts"("workspaceId", "brandId");

-- CreateIndex
CREATE INDEX "social_accounts_workspaceId_connectionStatus_idx" ON "social_accounts"("workspaceId", "connectionStatus");

-- CreateIndex
CREATE UNIQUE INDEX "social_accounts_workspaceId_id_key" ON "social_accounts"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "social_accounts_workspaceId_platform_platformAccountId_key" ON "social_accounts"("workspaceId", "platform", "platformAccountId");

-- CreateIndex
CREATE INDEX "services_workspaceId_isActive_archivedAt_idx" ON "services"("workspaceId", "isActive", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "services_workspaceId_id_key" ON "services"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "services_workspaceId_code_key" ON "services"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "service_packages_workspaceId_isActive_archivedAt_idx" ON "service_packages"("workspaceId", "isActive", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "service_packages_workspaceId_id_key" ON "service_packages"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "service_packages_workspaceId_code_key" ON "service_packages"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "service_package_items_workspaceId_serviceId_idx" ON "service_package_items"("workspaceId", "serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "service_package_items_workspaceId_packageId_serviceId_key" ON "service_package_items"("workspaceId", "packageId", "serviceId");

-- CreateIndex
CREATE INDEX "client_subscriptions_workspaceId_clientId_status_idx" ON "client_subscriptions"("workspaceId", "clientId", "status");

-- CreateIndex
CREATE INDEX "client_subscriptions_workspaceId_nextBillingDate_idx" ON "client_subscriptions"("workspaceId", "nextBillingDate");

-- CreateIndex
CREATE INDEX "client_subscriptions_workspaceId_archivedAt_idx" ON "client_subscriptions"("workspaceId", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "client_subscriptions_workspaceId_id_key" ON "client_subscriptions"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "client_subscriptions_workspaceId_clientId_id_key" ON "client_subscriptions"("workspaceId", "clientId", "id");

-- CreateIndex
CREATE INDEX "client_services_workspaceId_clientId_status_idx" ON "client_services"("workspaceId", "clientId", "status");

-- CreateIndex
CREATE INDEX "client_services_workspaceId_brandId_idx" ON "client_services"("workspaceId", "brandId");

-- CreateIndex
CREATE INDEX "client_services_workspaceId_subscriptionId_idx" ON "client_services"("workspaceId", "subscriptionId");

-- CreateIndex
CREATE INDEX "client_services_workspaceId_archivedAt_idx" ON "client_services"("workspaceId", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "client_services_workspaceId_id_key" ON "client_services"("workspaceId", "id");

-- AddForeignKey
ALTER TABLE "workspace_memberships" ADD CONSTRAINT "workspace_memberships_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_memberships" ADD CONSTRAINT "workspace_memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_counters" ADD CONSTRAINT "workspace_counters_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_workspaceId_accountManagerId_fkey" FOREIGN KEY ("workspaceId", "accountManagerId") REFERENCES "workspace_memberships"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_contacts" ADD CONSTRAINT "client_contacts_workspaceId_clientId_fkey" FOREIGN KEY ("workspaceId", "clientId") REFERENCES "clients"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brands" ADD CONSTRAINT "brands_workspaceId_clientId_fkey" FOREIGN KEY ("workspaceId", "clientId") REFERENCES "clients"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_accounts" ADD CONSTRAINT "social_accounts_workspaceId_clientId_fkey" FOREIGN KEY ("workspaceId", "clientId") REFERENCES "clients"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_accounts" ADD CONSTRAINT "social_accounts_workspaceId_clientId_brandId_fkey" FOREIGN KEY ("workspaceId", "clientId", "brandId") REFERENCES "brands"("workspaceId", "clientId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "services" ADD CONSTRAINT "services_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_packages" ADD CONSTRAINT "service_packages_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_package_items" ADD CONSTRAINT "service_package_items_workspaceId_packageId_fkey" FOREIGN KEY ("workspaceId", "packageId") REFERENCES "service_packages"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_package_items" ADD CONSTRAINT "service_package_items_workspaceId_serviceId_fkey" FOREIGN KEY ("workspaceId", "serviceId") REFERENCES "services"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_subscriptions" ADD CONSTRAINT "client_subscriptions_workspaceId_clientId_fkey" FOREIGN KEY ("workspaceId", "clientId") REFERENCES "clients"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_subscriptions" ADD CONSTRAINT "client_subscriptions_workspaceId_packageId_fkey" FOREIGN KEY ("workspaceId", "packageId") REFERENCES "service_packages"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_services" ADD CONSTRAINT "client_services_workspaceId_clientId_fkey" FOREIGN KEY ("workspaceId", "clientId") REFERENCES "clients"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_services" ADD CONSTRAINT "client_services_workspaceId_clientId_brandId_fkey" FOREIGN KEY ("workspaceId", "clientId", "brandId") REFERENCES "brands"("workspaceId", "clientId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_services" ADD CONSTRAINT "client_services_workspaceId_serviceId_fkey" FOREIGN KEY ("workspaceId", "serviceId") REFERENCES "services"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_services" ADD CONSTRAINT "client_services_workspaceId_clientId_subscriptionId_fkey" FOREIGN KEY ("workspaceId", "clientId", "subscriptionId") REFERENCES "client_subscriptions"("workspaceId", "clientId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_services" ADD CONSTRAINT "client_services_workspaceId_assignedTo_fkey" FOREIGN KEY ("workspaceId", "assignedTo") REFERENCES "workspace_memberships"("workspaceId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Additional business integrity constraints

CREATE UNIQUE INDEX "one_primary_contact_per_client"
ON "client_contacts" ("workspaceId", "clientId")
WHERE "isPrimary" = true AND "archivedAt" IS NULL;

CREATE UNIQUE INDEX "one_primary_brand_per_client"
ON "brands" ("workspaceId", "clientId")
WHERE "isPrimary" = true AND "archivedAt" IS NULL;

ALTER TABLE "client_contacts"
ADD CONSTRAINT "primary_contact_must_be_active"
CHECK (
  NOT "isPrimary" OR
  ("isActive" AND "archivedAt" IS NULL)
);

ALTER TABLE "clients"
ADD CONSTRAINT "client_archive_consistency"
CHECK (
  ("status" = 'archived') =
  ("archivedAt" IS NOT NULL)
);

ALTER TABLE "brands"
ADD CONSTRAINT "brand_archive_consistency"
CHECK (
  ("status" = 'archived') =
  ("archivedAt" IS NOT NULL)
);

ALTER TABLE "social_accounts"
ADD CONSTRAINT "social_account_publish_requirements"
CHECK (
  NOT "publishingEnabled" OR (
    "isActive" AND
    "archivedAt" IS NULL AND
    "connectionStatus" = 'connected' AND
    NOT "requiresReauthorization" AND
    COALESCE("capabilities" @> '{"canPublish": true}'::jsonb, false)
  )
);

ALTER TABLE "service_package_items"
ADD CONSTRAINT "package_item_quantity_positive"
CHECK ("quantity" > 0);

ALTER TABLE "services"
ADD CONSTRAINT "service_price_valid"
CHECK (
  ("defaultPrice" IS NULL AND "currencyCode" IS NULL)
  OR (
    "defaultPrice" IS NOT NULL AND
    "defaultPrice" >= 0 AND
    "currencyCode" IS NOT NULL
  )
);

ALTER TABLE "service_packages"
ADD CONSTRAINT "package_price_nonnegative"
CHECK ("price" >= 0);

ALTER TABLE "client_services"
ADD CONSTRAINT "client_service_price_nonnegative"
CHECK ("price" >= 0);

ALTER TABLE "client_subscriptions"
ADD CONSTRAINT "subscription_price_nonnegative"
CHECK ("price" >= 0);

ALTER TABLE "client_services"
ADD CONSTRAINT "client_service_date_order"
CHECK (
  "startDate" IS NULL OR
  "endDate" IS NULL OR
  "endDate" >= "startDate"
);

ALTER TABLE "client_services"
ADD CONSTRAINT "one_time_service_cannot_renew"
CHECK (
  "billingCycle" <> 'one_time' OR NOT "autoRenew"
);

ALTER TABLE "client_subscriptions"
ADD CONSTRAINT "subscription_requires_recurring_cycle"
CHECK ("billingCycle" <> 'one_time');

ALTER TABLE "client_subscriptions"
ADD CONSTRAINT "subscription_date_order"
CHECK (
  "startDate" IS NULL OR
  "endDate" IS NULL OR
  "endDate" >= "startDate"
);

ALTER TABLE "client_subscriptions"
ADD CONSTRAINT "subscription_period_order"
CHECK (
  "currentPeriodStart" IS NULL OR
  "currentPeriodEnd" IS NULL OR
  "currentPeriodEnd" >= "currentPeriodStart"
);

ALTER TABLE "workspace_counters"
ADD CONSTRAINT "workspace_counter_nonnegative"
CHECK ("value" >= 0);
