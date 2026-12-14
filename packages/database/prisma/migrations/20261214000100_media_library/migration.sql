-- CreateTable
CREATE TABLE "media_storage" (
    "workspaceId" TEXT NOT NULL,
    "account" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "credential" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "media_storage_pkey" PRIMARY KEY ("workspaceId")
);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "folder" TEXT NOT NULL,
    "tags" TEXT[],
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "md5" TEXT NOT NULL,
    "thumbnail" TEXT,
    "favorite" BOOLEAN NOT NULL DEFAULT false,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_events" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "media_assets_workspaceId_ready_createdAt_idx" ON "media_assets"("workspaceId", "ready", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_workspaceId_brandId_sha256_key" ON "media_assets"("workspaceId", "brandId", "sha256");

-- CreateIndex
CREATE INDEX "media_events_assetId_createdAt_idx" ON "media_events"("assetId", "createdAt");

-- AddForeignKey
ALTER TABLE "media_storage" ADD CONSTRAINT "media_storage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_workspaceId_clientId_brandId_fkey" FOREIGN KEY ("workspaceId", "clientId", "brandId") REFERENCES "brands"("workspaceId", "clientId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_events" ADD CONSTRAINT "media_events_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "media_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
