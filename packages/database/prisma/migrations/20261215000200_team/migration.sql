ALTER TABLE "content_posts" ADD COLUMN "reviewerId" TEXT;
ALTER TABLE "content_posts" ADD CONSTRAINT "content_posts_workspaceId_reviewerId_fkey"
 FOREIGN KEY ("workspaceId","reviewerId") REFERENCES "workspace_memberships"("workspaceId","userId") ON DELETE RESTRICT ON UPDATE NO ACTION;
CREATE INDEX "content_posts_workspaceId_reviewerId_status_idx" ON "content_posts"("workspaceId","reviewerId","status");
CREATE TABLE "team_events" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "actorId" TEXT NOT NULL,
  "recipientId" TEXT,
  "subjectId" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP(3)
);
CREATE INDEX "team_events_workspaceId_createdAt_idx" ON "team_events"("workspaceId","createdAt");
CREATE INDEX "team_events_workspaceId_recipientId_readAt_idx" ON "team_events"("workspaceId","recipientId","readAt");
