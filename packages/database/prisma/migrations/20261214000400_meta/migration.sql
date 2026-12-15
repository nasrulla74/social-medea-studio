-- CreateTable
CREATE TABLE "meta_flows" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumed" BOOLEAN NOT NULL DEFAULT false,
    "pairing" TEXT,
    "credential" TEXT,

    CONSTRAINT "meta_flows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meta_accounts" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "credential" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meta_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meta_deliveries" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "postRevision" INTEGER NOT NULL,
    "caption" TEXT NOT NULL,
    "slotId" TEXT,
    "dedup" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "due" TIMESTAMP(3) NOT NULL,
    "message" TEXT NOT NULL DEFAULT '',
    "remoteId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meta_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "meta_flows_expiresAt_idx" ON "meta_flows"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "meta_accounts_workspaceId_brandId_platform_key" ON "meta_accounts"("workspaceId", "brandId", "platform");

-- CreateIndex
CREATE UNIQUE INDEX "meta_accounts_workspaceId_platform_target_key" ON "meta_accounts"("workspaceId", "platform", "target");

-- CreateIndex
CREATE UNIQUE INDEX "meta_deliveries_slotId_key" ON "meta_deliveries"("slotId");

-- CreateIndex
CREATE UNIQUE INDEX "meta_deliveries_dedup_key" ON "meta_deliveries"("dedup");

-- CreateIndex
CREATE INDEX "meta_deliveries_workspaceId_createdAt_idx" ON "meta_deliveries"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "meta_deliveries_status_due_idx" ON "meta_deliveries"("status", "due");

-- AddForeignKey
ALTER TABLE "meta_deliveries" ADD CONSTRAINT "meta_deliveries_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "publication_slots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
