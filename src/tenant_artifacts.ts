import { createHash } from "node:crypto";

export type ArtifactKind = "donor_receipt" | "volunteer_reminder" | "campaign_report";

export type ArtifactRequest = {
  tenantId: string;
  artifactKind: ArtifactKind;
  documentId: string;
  contentType: "application/pdf" | "text/csv";
};

const folderByKind: Record<ArtifactKind, string> = {
  donor_receipt: "receipts",
  volunteer_reminder: "reminders",
  campaign_report: "reports",
};

export function planTenantArtifact(input: ArtifactRequest) {
  const bucket = `nonprofit-${input.tenantId}`;
  const extension = input.contentType === "application/pdf" ? "pdf" : "csv";
  const key = `${folderByKind[input.artifactKind]}/${input.documentId}.${extension}`;
  const idempotencyKey = createHash("sha256")
    .update(`${bucket}:${key}:${input.contentType}`)
    .digest("hex");

  return {
    bucket,
    key,
    contentType: input.contentType,
    maxBytes: 10 * 1024 * 1024,
    idempotencyKey,
  };
}
