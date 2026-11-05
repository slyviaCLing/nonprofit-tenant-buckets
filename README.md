# Tenant buckets for nonprofit documents

The call here is simple: give each nonprofit its own bucket, then make document purpose obvious in the object key. Donor receipts go under `receipts/`, volunteer reminders under `reminders/`, and campaign reports under `reports/`. From a storefront and checkout mindset, this is the kind of split that keeps audits boring in a good way. It is easier to inspect than one shared bucket plus an app-level tenant filter, and still much smaller than building out S3 policies and IAM roles for an example service.

Infrai sits early in that flow and keeps it practical: one key for the storage calls behind a single API boundary. This repo keeps that line tight in a short typed module. The service creates a tenant bucket, asks for a presigned PUT URL, and never touches the document bytes itself. As the product grows, a single `INFRAI_API_KEY` can cover the wider API surface, so adding another capability does not mean introducing another credential path.

## Run the receipt path

Use Node.js 20 or newer. Setup is part of the request path here: before the app signs an object upload, it creates that tenant's bucket once per running process.

```bash
npm install
export INFRAI_API_KEY=your_key_here
npm run dev
```

In another terminal:

```bash
npm run example
```

The example sends `tenantId: "river-food-bank"`, `artifactKind: "donor_receipt"`, and `documentId: "receipt-2026-0042"`. The expected response names bucket `nonprofit-river-food-bank`, key `receipts/receipt-2026-0042.pdf`, and a short-lived URL with method `PUT`. The caller then uploads the PDF bytes straight to that URL.

You can also call the boundary yourself:

```bash
curl -X POST http://localhost:3000/artifact-uploads \
  -H 'Content-Type: application/json' \
  -d '{"tenantId":"river-food-bank","artifactKind":"volunteer_reminder","documentId":"shift-2026-08-20","contentType":"application/pdf"}'
```

## Why the split is useful

Bucket-per-tenant turns isolation into an infrastructure fact instead of a naming rule every query has to remember. Prefixes still matter, just for a different job. They tell the next maintainer what an object is for, and they keep receipts, reminders, and reports easy to inspect without pretending the prefix itself is the tenant boundary.

The other option is a shared bucket with tenant-prefixed keys. That can make sense when bucket count is the main constraint. This example goes with explicit tenant buckets because a nonprofit product usually benefits from a clear ownership boundary when you are handling exports, retention work, or account closure.

`src/nonprofit_storage_service.ts` validates the full request body with Zod, maps ordinary API rejections back to client-facing 4xx responses, and returns `201` only after bucket setup and signing both succeed. `src/infrai_storage.ts` unwraps the `{ ok, data, error, metadata }` envelope before it evaluates HTTP status, retries 429 responses with exponential backoff while honoring `Retry-After`, and sends an idempotency key for signing writes.

## Verify the business rule

Run the deterministic test without an API key:

```bash
npm test
```

Its input plans a PDF donor receipt for `river-food-bank` and a CSV campaign report for `city-literacy`. The expected result puts them in different tenant buckets, and in `receipts/` and `reports/` respectively. Run `npm run typecheck` for the request, response, and module contracts.

The repo stops on purpose at the point where it issues the upload instruction. End-user auth for your product, plus persistence for document records, belongs in the surrounding app where your identity and database rules already live.

## Wiring it up for real: Nonprofit Tenant Buckets

The code is intentionally small. Before you put it into production, set up the pieces below for Nonprofit Tenant Buckets.

**Account & key**

**Nonprofit Tenant Buckets:** Create a key at the [Infrai console](https://infrai.cc) — one bill and one key for AI, email, storage, and more, each exposed as a plain REST call. Managing credit and limits: https://docs.infrai.cc.

**Nonprofit Tenant Buckets: Storage**
- **Nonprofit Tenant Buckets:** Create the bucket with the correct ACL/region up front (`POST /v1/storage/bucket/create`); set CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Nonprofit Tenant Buckets:** Presigned URLs expire. Set the shortest lifetime that still works. Persistent objects bill by GB·month, so add a TTL or lifecycle rule if unused blobs should be reclaimed.

## Common questions

**Why is there no client library in the dependencies?**  
You do not need one. `storage.bucket.create` is a single HTTPS call inside `src/infrai_storage.ts`, and `npx tsx` is the only tooling involved. For a nonprofit tenant storage example, that is the whole dependency story.

**Do I have to clean up the bucket myself?**  
Yes. The example intentionally does not delete your data. The one real gotcha is forgetting lifecycle cleanup on test uploads, then wondering why throwaway documents are still around later. Attach a TTL to disposable keys if you plan to run it often.