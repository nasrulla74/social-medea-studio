ALTER TABLE "users" ADD COLUMN "recoveryHash" TEXT;
CREATE TABLE "workspace_invites" (
 "id" TEXT PRIMARY KEY, "workspaceId" TEXT NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "email" TEXT NOT NULL, "role" "WorkspaceRole" NOT NULL, "tokenHash" TEXT NOT NULL UNIQUE,
 "expiresAt" TIMESTAMP(3) NOT NULL, UNIQUE ("workspaceId","email")
);
