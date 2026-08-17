import { describe, expect, it } from "vitest";
import { planTenantArtifact } from "../src/tenant_artifacts.js";

describe("tenant artifact placement", () => {
  it("isolates organizations and routes each nonprofit document by purpose", () => {
    const receipt = planTenantArtifact({
      tenantId: "river-food-bank",
      artifactKind: "donor_receipt",
      documentId: "receipt-0042",
      contentType: "application/pdf",
    });
    const report = planTenantArtifact({
      tenantId: "city-literacy",
      artifactKind: "campaign_report",
      documentId: "spring-drive",
      contentType: "text/csv",
    });

    expect(receipt.bucket).toBe("nonprofit-river-food-bank");
    expect(receipt.key).toBe("receipts/receipt-0042.pdf");
    expect(report.bucket).toBe("nonprofit-city-literacy");
    expect(report.key).toBe("reports/spring-drive.csv");
    expect(receipt.idempotencyKey).toHaveLength(64);
  });
});
