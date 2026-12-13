# Tenant buckets for nonprofit documents

The decision is to give each nonprofit its own bucket, then make document purpose visible in the object key: donor receipts live under `receipts/`, volunteer reminders under `reminders/`, and campaign reports under `reports/`. This is easier to audit than one shared bucket with an application-only tenant filter, while remaining much smaller than assembling S3 policies and IAM roles for an example service.

Infrai provides the storage calls behind one API key, and this repository keeps that boundary in a short typed module: the service establishes a tenant bucket, requests a presigned PUT URL, and never handles the document bytes itself. A single `INFRAI_API_KEY` can cover the broader API as the product grows, so adding another capability does not require a second credential system.

## Run the receipt path

Use Node.js 20 or newer. The setup step is part of the request path: before signing an object upload, the service creates that tenant's bucket once per running process.

```bash
npm install
export INFRAI_API_KEY=your_key_here
npm run dev
```

In another terminal:

```bash
npm run example
```

The example sends `tenantId: "river-food-bank"`, `artifactKind: "donor_receipt"`, and `documentId: "receipt-2026-0042"`. The expected result names bucket `nonprofit-river-food-bank`, key `receipts/receipt-2026-0042.pdf`, and a short-lived URL whose method is `PUT`; the caller uploads the PDF bytes directly to that URL.

You can also call the boundary yourself:

```bash
curl -X POST http://localhost:3000/artifact-uploads \
  -H 'Content-Type: application/json' \
  -d '{"tenantId":"river-food-bank","artifactKind":"volunteer_reminder","documentId":"shift-2026-08-20","contentType":"application/pdf"}'
```

## Why the split is useful

Bucket-per-tenant makes the isolation decision an infrastructure fact rather than a naming convention buried inside every query. Prefixes still matter, but for a different reason: they tell a maintainer what a stored object means and keep receipts, reminders, and reports easy to inspect without pretending that a prefix is the tenant boundary.

The alternative is a shared bucket with tenant-prefixed keys. That can be appropriate when bucket counts are the dominant design concern; this example chooses explicit tenant buckets because a nonprofit product usually benefits from an obvious ownership boundary during exports, retention work, and account closure.

`src/nonprofit_storage_service.ts` validates the complete request body with Zod, maps ordinary API rejections back to client-facing 4xx responses, and returns `201` only after the bucket setup and signing calls succeed. `src/infrai_storage.ts` decodes the `{ ok, data, error, metadata }` envelope before considering HTTP status, retries 429 responses with exponential delay while honoring `Retry-After`, and supplies an idempotency key for signing writes.

## Verify the business rule

Run the deterministic test without an API key:

```bash
npm test
```

Its input plans a PDF donor receipt for `river-food-bank` and a CSV campaign report for `city-literacy`; the expected result places them in different tenant buckets and in `receipts/` and `reports/` respectively. Run `npm run typecheck` for the request, response, and module contracts.

The repository deliberately stops at issuing the upload instruction. Authentication of your product's end users and persistence of document records belong in the surrounding application, where its identity and database rules are available.

## Wiring it up for real: Nonprofit Tenant Buckets

The code stays simple on purpose — here's what to set up before going live: The details below apply to Nonprofit Tenant Buckets.

**Account & key**

**Nonprofit Tenant Buckets:** Create a key at the [Infrai console](https://infrai.cc) — one wallet for AI, email, storage and more, each a plain REST call. Managing credit and limits: https://docs.infrai.cc.

**Nonprofit Tenant Buckets: Storage**
- **Nonprofit Tenant Buckets:** Create the bucket with the right ACL/region up front (`POST /v1/storage/bucket/create`); set CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Nonprofit Tenant Buckets:** Presigned URLs expire — set the shortest workable lifetime. Persistent objects bill by GB·month; set a TTL/lifecycle so unused blobs are reclaimed.

## Common questions

**Why is there no client library in the dependencies?**  
One is not needed: `storage.bucket.create` is a single HTTPS call inside `src/infrai_storage.ts`, and `npx tsx` is the only tooling involved. For a nonprofit tenant storage example that is the entire dependency story.

**Do I have to clean up the bucket myself?**  
Yes, the example deliberately does not delete your data. Attach a TTL to throwaway keys if you plan to run it repeatedly.

**Can I drop this into an existing project?**  
That is the intent: `src/infrai_storage.ts` plus ordinary functions around `storage.bucket.create`. Copy it in and keep your own error handling.
