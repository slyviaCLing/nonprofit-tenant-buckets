const response = await fetch("http://localhost:3000/artifact-uploads", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    tenantId: "river-food-bank",
    artifactKind: "donor_receipt",
    documentId: "receipt-2026-0042",
    contentType: "application/pdf",
  }),
});

console.log(await response.json());

export {};
