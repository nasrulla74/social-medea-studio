-- CreateTable
CREATE TABLE "billing_invoices" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "customer" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "issued" TEXT NOT NULL,
    "due" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "paid" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_payments" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "receipt" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "billing_invoices_workspaceId_reference_key" ON "billing_invoices"("workspaceId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "billing_invoices_workspaceId_source_key" ON "billing_invoices"("workspaceId", "source");

-- CreateIndex
CREATE UNIQUE INDEX "billing_payments_invoiceId_receipt_key" ON "billing_payments"("invoiceId", "receipt");

-- AddForeignKey
ALTER TABLE "billing_invoices" ADD CONSTRAINT "billing_invoices_workspaceId_clientId_fkey" FOREIGN KEY ("workspaceId", "clientId") REFERENCES "clients"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "billing_invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE billing_invoices ADD CHECK (amount > 0 AND paid BETWEEN 0 AND amount AND due >= issued);
ALTER TABLE billing_payments ADD CHECK (amount > 0);
ALTER TABLE workflow_runs ADD COLUMN "billingId" TEXT;
CREATE UNIQUE INDEX "workflow_runs_billingId_key" ON workflow_runs("billingId");
