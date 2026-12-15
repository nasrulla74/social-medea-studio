-- CreateTable
CREATE TABLE "daily_metrics" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "campaignId" TEXT,
    "scope" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "impressions" INTEGER NOT NULL,
    "likes" INTEGER NOT NULL,
    "comments" INTEGER NOT NULL,
    "shares" INTEGER NOT NULL,
    "clicks" INTEGER NOT NULL,
    "conversions" INTEGER NOT NULL,
    "revenue" INTEGER,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "daily_metrics_workspaceId_day_idx" ON "daily_metrics"("workspaceId", "day");

-- CreateIndex
CREATE INDEX "daily_metrics_campaignId_idx" ON "daily_metrics"("campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "daily_metrics_workspaceId_brandId_day_platform_scope_key" ON "daily_metrics"("workspaceId", "brandId", "day", "platform", "scope");

-- CreateIndex
CREATE INDEX "content_posts_workspaceId_createdAt_idx" ON "content_posts"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "meta_deliveries_workspaceId_due_idx" ON "meta_deliveries"("workspaceId", "due");

-- AddForeignKey
ALTER TABLE "daily_metrics" ADD CONSTRAINT "daily_metrics_workspaceId_brandId_fkey" FOREIGN KEY ("workspaceId", "brandId") REFERENCES "brands"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_metrics" ADD CONSTRAINT "daily_metrics_workspaceId_brandId_campaignId_fkey" FOREIGN KEY ("workspaceId", "brandId", "campaignId") REFERENCES "campaigns"("workspaceId", "brandId", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "daily_metrics" ADD CONSTRAINT "daily_metrics_scope_check"
CHECK ("scope" = COALESCE("campaignId", '') AND ("campaignId" IS NOT NULL OR "revenue" IS NULL));
