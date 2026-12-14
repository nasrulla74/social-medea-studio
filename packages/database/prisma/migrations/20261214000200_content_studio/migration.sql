-- CreateTable
CREATE TABLE "content_posts" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "brief" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "hashtags" TEXT NOT NULL,
    "imagePrompt" TEXT NOT NULL,
    "assetId" TEXT,
    "day" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "feedback" TEXT NOT NULL DEFAULT '',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "authorId" TEXT NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_posts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "content_posts_workspaceId_brandId_updatedAt_idx" ON "content_posts"("workspaceId", "brandId", "updatedAt");

-- CreateIndex
CREATE INDEX "content_posts_workspaceId_day_idx" ON "content_posts"("workspaceId", "day");

-- AddForeignKey
ALTER TABLE "content_posts" ADD CONSTRAINT "content_posts_workspaceId_clientId_brandId_fkey" FOREIGN KEY ("workspaceId", "clientId", "brandId") REFERENCES "brands"("workspaceId", "clientId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_posts" ADD CONSTRAINT "content_posts_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
