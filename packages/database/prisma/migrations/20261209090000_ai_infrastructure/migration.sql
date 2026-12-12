CREATE TABLE "ai_connections" (
 "id" TEXT NOT NULL PRIMARY KEY, "workspaceId" TEXT NOT NULL, "name" TEXT NOT NULL, "provider" TEXT NOT NULL, "model" TEXT NOT NULL, "credential" TEXT NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "ai_connections_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ai_connections_workspaceId_id_key" ON "ai_connections"("workspaceId", "id");
CREATE TABLE "ai_agents" (
 "id" TEXT NOT NULL PRIMARY KEY, "workspaceId" TEXT NOT NULL, "connectionId" TEXT NOT NULL, "name" TEXT NOT NULL, "description" TEXT NOT NULL, "model" TEXT NOT NULL, "prompt" TEXT NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "ai_agents_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "ai_agents_workspaceId_connectionId_fkey" FOREIGN KEY ("workspaceId", "connectionId") REFERENCES "ai_connections"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ai_agents_workspaceId_id_key" ON "ai_agents"("workspaceId", "id");
CREATE INDEX "ai_agents_workspaceId_connectionId_idx" ON "ai_agents"("workspaceId", "connectionId");
