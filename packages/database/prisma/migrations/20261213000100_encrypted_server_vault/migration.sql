CREATE TABLE "server_vaults" (
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    PRIMARY KEY ("workspaceId", "userId"),
    FOREIGN KEY ("workspaceId", "userId") REFERENCES "workspace_memberships"("workspaceId", "userId") ON DELETE CASCADE ON UPDATE CASCADE
);
