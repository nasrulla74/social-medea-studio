-- AlterTable
ALTER TABLE "content_posts" ADD COLUMN     "campaignId" TEXT;

-- CreateTable
CREATE TABLE "campaigns" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "brief" TEXT NOT NULL,
    "platforms" TEXT[],
    "start" TEXT NOT NULL,
    "end" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "budget" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "target" INTEGER NOT NULL,
    "actual" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaign_expenses" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "voided" BOOLEAN NOT NULL DEFAULT false,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campaign_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "campaigns_workspaceId_archived_start_idx" ON "campaigns"("workspaceId", "archived", "start");

-- CreateIndex
CREATE UNIQUE INDEX "campaigns_workspaceId_brandId_id_key" ON "campaigns"("workspaceId", "brandId", "id");

-- CreateIndex
CREATE INDEX "campaign_expenses_campaignId_day_idx" ON "campaign_expenses"("campaignId", "day");

-- CreateIndex
CREATE INDEX "content_posts_workspaceId_campaignId_idx" ON "content_posts"("workspaceId", "campaignId");

-- AddForeignKey
ALTER TABLE "content_posts" ADD CONSTRAINT "content_posts_workspaceId_brandId_campaignId_fkey" FOREIGN KEY ("workspaceId", "brandId", "campaignId") REFERENCES "campaigns"("workspaceId", "brandId", "id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_workspaceId_clientId_brandId_fkey" FOREIGN KEY ("workspaceId", "clientId", "brandId") REFERENCES "brands"("workspaceId", "clientId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_expenses" ADD CONSTRAINT "campaign_expenses_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
