import { createServer, type ServerResponse } from "node:http";
import { z } from "zod";
import { InfraiError, infrai } from "./infrai_storage.js";
import { planTenantArtifact } from "./tenant_artifacts.js";

const requestSchema = z.object({
  tenantId: z.string().regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/),
  artifactKind: z.enum(["donor_receipt", "volunteer_reminder", "campaign_report"]),
  documentId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  contentType: z.enum(["application/pdf", "text/csv"]),
}).strict();

const bucketSetup = new Map<string, Promise<void>>();

function ensureTenantBucket(bucket: string): Promise<void> {
  let setup = bucketSetup.get(bucket);
  if (!setup) {
    setup = infrai.storage.bucket.create(bucket).then(() => undefined);
    bucketSetup.set(bucket, setup);
    setup.catch(() => bucketSetup.delete(bucket));
  }
  return setup;
}

async function readJson(request: import("node:http").IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function send(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

export const server = createServer(async (request, response) => {
  if (request.method !== "POST" || request.url !== "/artifact-uploads") {
    send(response, 404, { error: "Route not found" });
    return;
  }

  try {
    const input = requestSchema.parse(await readJson(request));
    const plan = planTenantArtifact({
      tenantId: input.tenantId,
      artifactKind: input.artifactKind,
      documentId: input.documentId,
      contentType: input.contentType,
    });
    await ensureTenantBucket(plan.bucket);
    const signed = await infrai.storage.object.presign(plan.bucket, plan.key, {
      op: "put",
      expires_seconds: 600,
      content_type: plan.contentType,
      max_bytes: plan.maxBytes,
      idempotency_key: plan.idempotencyKey,
    });
    send(response, 201, {
      bucket: plan.bucket,
      key: plan.key,
      upload: { method: "PUT", url: signed.url, expiresSeconds: 600 },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      send(response, 400, { error: "Invalid request body", issues: error.issues });
    } else if (error instanceof InfraiError) {
      send(response, error.status >= 400 && error.status < 500 ? error.status : 502, {
        error: error.code,
        message: error.message,
      });
    } else {
      send(response, 500, { error: "Request could not be completed" });
    }
  }
});

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT ?? 3000);
  server.listen(port, () => console.log(`Nonprofit storage service listening on http://localhost:${port}`));
}
