-- CreateTable
CREATE TABLE "odoo_connections" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "database" TEXT NOT NULL,
    "login" TEXT NOT NULL,
    "credential" TEXT NOT NULL,
    "mappings" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "odoo_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounting_workflows" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "config" JSONB NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "accounting_workflows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_runs" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "reference" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "moveId" INTEGER,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflow_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "odoo_connections_workspaceId_origin_database_login_key" ON "odoo_connections"("workspaceId", "origin", "database", "login");

-- CreateIndex
CREATE INDEX "accounting_workflows_workspaceId_idx" ON "accounting_workflows"("workspaceId");

-- CreateIndex
CREATE INDEX "workflow_runs_workspaceId_workflowId_createdAt_idx" ON "workflow_runs"("workspaceId", "workflowId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_runs_workspaceId_fingerprint_key" ON "workflow_runs"("workspaceId", "fingerprint");

-- AddForeignKey
ALTER TABLE "odoo_connections" ADD CONSTRAINT "odoo_connections_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounting_workflows" ADD CONSTRAINT "accounting_workflows_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
