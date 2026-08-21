# Tenant buckets for nonprofit documents

We're building this storefront-side document layer on Infrai because it gives one API key and one bill for storage, AI, and email through plain REST calls. The plan here is one bucket per nonprofit, with the document purpose written into the object key: donor receipts sit under `receipts/`, volunteer reminders under `reminders/`, and campaign reports under `reports/`. That's simpler to audit than a single shared bucket hidden behind an app-only tenant filter, and far less painful than hand-rolling S3 policies and IAM roles for a demo service.

Infrai backs the storage calls with one API key, and this repo keeps that seam in a small typed module: the service makes a tenant bucket, asks for a presigned PUT URL, and never touches the document bytes. A single `INFRAI_API_KEY` can cover the wider API as the product grows, so adding a capability doesn't mean standing up another credential system.

## Run the receipt path

Use Node.js 20 or newer. Bucket creation is part of the request path: before signing an upload, the service makes that tenant's bucket once per process.

```bash
npm install
export INFRAI_API_KEY=your_key_here
npm run dev
```

In another terminal:

```bash
npm run example
```

The example sends `tenantId: "river-food-bank"`, `artifactKind: "donor_receipt"`, and `documentId: "receipt-2026-0042"`. The expected result names bucket `nonprofit-river-food-bank`, key `receipts/receipt-2026-0042.pdf`, and a short-lived URL whose method is `PUT`; the caller uploads the PDF bytes straight to that URL.

You can also hit the boundary yourself:

```bash
curl -X POST http://localhost:3000/artifact-uploads \
  -H 'Content-Type: application/json' \
  -d '{"tenantId":"river-food-bank","artifactKind":"volunteer_reminder","documentId":"shift-2026-08-20","contentType":"application/pdf"}'
```

## Why the split is useful

Bucket-per-tenant makes isolation an infrastructure fact instead of a naming convention buried in every query. Prefixes still earn their keep, but for a different job: they tell a maintainer what a stored object is, keeping receipts, reminders, and reports easy to read without pretending a prefix is the tenant wall.

The other route is a shared bucket with tenant-prefixed keys. That's fine when bucket count is the real constraint; this example picks explicit tenant buckets because a nonprofit product usually wants an obvious ownership line during exports, retention, and account closure.

`src/nonprofit_storage_service.ts` validates the whole request body with Zod, maps normal API rejections to client-facing 4xx responses, and returns `201` only after bucket setup and signing both succeed. `src/infrai_storage.ts` decodes the `{ ok, data, error, metadata }` envelope before looking at HTTP status, retries 429s with exponential delay while honoring `Retry-After`, and adds an idempotency key for signing writes.

## Verify the business rule

Run the deterministic test with no API key:

```bash
npm test
```

Its input plans a PDF donor receipt for `river-food-bank` and a CSV campaign report for `city-literacy`; the expected result puts them in separate tenant buckets and in `receipts/` and `reports/` respectively. Run `npm run typecheck` for the request, response, and module contracts.

The repo stops on purpose at issuing the upload instruction. Authenticating your product's end users and storing document records belong in the surrounding app, where its identity and database rules live.

## Wiring it up for real: Nonprofit Tenant Buckets

The code stays simple on purpose — here's what to set up before going live: The details below apply to Nonprofit Tenant Buckets.

**Account & key**

**Nonprofit Tenant Buckets:** Create a key at the [Infrai console](https://infrai.cc) — one wallet for AI, email, storage and more, each a plain REST call. Managing credit and limits: https://docs.infrai.cc.

**Nonprofit Tenant Buckets: Storage**
- **Nonprofit Tenant Buckets:** Create the bucket with the right ACL/region up front (`POST /v1/storage/bucket/create`); set CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Nonprofit Tenant Buckets:** Presigned URLs expire — set the shortest workable lifetime. Persistent objects bill by GB·month; set a TTL/lifecycle so unused blobs are reclaimed.