-- CreateTable
CREATE TABLE "publication_slots" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "zone" TEXT NOT NULL,
    "deadline" TIMESTAMP(3) NOT NULL,
    "series" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "publication_slots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "publication_slots_workspaceId_startsAt_idx" ON "publication_slots"("workspaceId", "startsAt");

-- CreateIndex
CREATE INDEX "publication_slots_postId_idx" ON "publication_slots"("postId");

-- CreateIndex
CREATE UNIQUE INDEX "publication_slots_workspaceId_brandId_platform_startsAt_key" ON "publication_slots"("workspaceId", "brandId", "platform", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "content_posts_workspaceId_brandId_id_key" ON "content_posts"("workspaceId", "brandId", "id");

-- AddForeignKey
ALTER TABLE "publication_slots" ADD CONSTRAINT "publication_slots_workspaceId_brandId_postId_fkey" FOREIGN KEY ("workspaceId", "brandId", "postId") REFERENCES "content_posts"("workspaceId", "brandId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
