// Styling and writing sessions, AI settings and the local runner protocol for Copy Their Style.
import type { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { executionSchema } from "../../shared/copytheirstyle/ai";
import { draftResultSchema, platforms, postSchema, type DraftResult, type Look, type Product, type RecordItem } from "../../shared/copytheirstyle/model";
import { defaultPrompts, promptInfo, taskInstructions } from "../../shared/copytheirstyle/prompts";
import {
  questionsResultSchema,
  sessionRequestSchema,
  stylingResultSchema,
  topicRequestSchema,
  topicSchema,
  type StylingReport,
  type TopicSession,
} from "../../shared/copytheirstyle/sessions";
import { validateWritingResult } from "../../shared/copytheirstyle/writing";
import { publicAIConfig, readAIConfig, readPromptOverrides, saveAIConfig, savePromptOverrides } from "./ai-settings";
import { fail, get, list, now, type StyleEnv } from "./db";

export async function readSessions(db: D1Database): Promise<TopicSession[]> {
  const rows = await db.prepare("SELECT * FROM sessions ORDER BY created_at DESC LIMIT 500").all<any>();
  return rows.results.map((r) => ({
    id: r.id,
    kind: r.kind,
    productId: r.product_id,
    lookId: r.look_id,
    topic: JSON.parse(r.topic),
    guidance: r.guidance,
    status: r.status,
    progress: r.progress,
    jobId: r.job_id,
    result: r.result ? JSON.parse(r.result) : null,
    error: r.error,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

const compact = (p: RecordItem<Product>) => {
  const { imageId, sellerClaims, commission, ...data } = p.data;
  return { id: p.id, ...data, sellerClaimsUnverified: sellerClaims };
};
export type Snapshot = {
  look: (Omit<Look, "imageId"> & { id: string }) | null;
  products: ReturnType<typeof compact>[];
  catalogue: ReturnType<typeof compact>[];
};
/** Everything the AI (gateway or MCP client) needs about a session's subject, frozen at queue time. */
export async function snapshot(env: StyleEnv, subject: { productId?: string; lookId?: string }): Promise<Snapshot> {
  const all = await list<Product>(env.DB, "product");
  const byId = new Map(all.map((p) => [p.id, p]));
  let look: Snapshot["look"] = null;
  let products: RecordItem<Product>[];
  if (subject.lookId) {
    const record = await get<Look>(env.DB, subject.lookId, "look");
    const { imageId, ...data } = record.data;
    look = { id: record.id, ...data };
    const ids = [...new Set(data.pieces.map((p) => p.productId).filter(Boolean))];
    products = ids.map((id) => byId.get(id)).filter((p): p is RecordItem<Product> => !!p);
  } else products = [await get<Product>(env.DB, subject.productId!, "product")];
  return { look, products: products.map(compact), catalogue: all.slice(0, 200).map(compact) };
}
function requireWritable(context: Snapshot) {
  if (!context.products.length) fail("Link at least one product to this look before writing about it.");
  if (context.products.some((p) => !p.confirmed)) fail("Confirm every linked product before starting writing sessions.");
}

/** The five draft posts (one per platform) that a writing session creates. */
function postStatements(env: StyleEnv, draft: DraftResult, subject: { lookId: string; productIds: string[] }, guard?: { jobId: string; claimToken: string }) {
  const time = now();
  const ids = platforms.map(() => crypto.randomUUID());
  const statements = platforms.map((platform, i) => {
    const data = postSchema.parse({
      lookId: subject.lookId,
      productIds: subject.productIds,
      title: draft.title,
      platform,
      segments: draft[platform],
      headline: platform === "pinterest" ? draft.headline : "",
      linkUrl: platform === "pinterest" ? draft.pinterestLink : "",
      status: "draft",
      warnings: draft.warnings,
      aesthetic: draft.aesthetic ?? null,
      series: draft.series ?? null,
    });
    return guard
      ? env.DB.prepare(
          "INSERT INTO records(id,kind,data,created_at,updated_at) SELECT ?,'post',?,?,? WHERE EXISTS (SELECT 1 FROM jobs WHERE id=? AND status='running' AND claim_token=?)",
        ).bind(ids[i], JSON.stringify(data), time, time, guard.jobId, guard.claimToken)
      : env.DB.prepare("INSERT INTO records(id,kind,data,created_at,updated_at) VALUES(?,'post',?,?,?)").bind(ids[i], JSON.stringify(data), time, time);
  });
  return { ids, statements };
}
/** Styling output may reference only catalogue products; "exact" needs a note naming its source. */
export function validateStyling(report: StylingReport, catalogueIds: string[]) {
  const allowed = new Set(catalogueIds);
  for (const piece of report.pieces) {
    if (piece.productIds.some((id) => !allowed.has(id)))
      throw new HTTPException(400, { message: `Styling output linked "${piece.piece}" to a product that is not in the catalogue.` });
    if (piece.match === "none" && piece.productIds.length)
      throw new HTTPException(400, { message: `"${piece.piece}" is marked as no match but lists products.` });
    if (piece.match !== "none" && !piece.productIds.length)
      throw new HTTPException(400, { message: `"${piece.piece}" needs at least one product for a ${piece.match} match.` });
    if (piece.match === "exact" && !piece.note.trim())
      throw new HTTPException(400, { message: `"${piece.piece}" is an exact match without a note saying how it was confirmed.` });
  }
}
const affiliateUrls = (context: Snapshot) => context.products.map((p) => p.affiliateUrl);
function checkedDraft(value: unknown, context: Snapshot) {
  try {
    return validateWritingResult(value, affiliateUrls(context));
  } catch (e) {
    throw new HTTPException(400, { message: (e as Error).message });
  }
}

export const finishBodySchema = z.object({
  claimToken: z.string(),
  result: z.unknown().optional(),
  error: z.string().max(2000).optional(),
  usage: z.unknown().optional(),
  execution: executionSchema.optional(),
});
const externalSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("styling"),
    lookId: z.string().min(1),
    topic: topicSchema,
    guidance: z.string().trim().max(4000).default(""),
    author: z.string().trim().min(1).max(80).default("Claude via MCP"),
    report: stylingResultSchema,
  }),
  z.object({
    kind: z.literal("writing"),
    lookId: z.string().trim().default(""),
    productId: z.string().trim().default(""),
    topic: topicSchema,
    guidance: z.string().trim().max(4000).default(""),
    author: z.string().trim().min(1).max(80).default("Claude via MCP"),
    draft: draftResultSchema,
  }),
]);

export function registerSessionRoutes(app: Hono<{ Bindings: StyleEnv }>) {
  // ---- Settings ----
  app.get("/api/settings/ai", async (c) => c.json(await publicAIConfig(c.env)));
  app.put("/api/settings/ai", async (c) => c.json(await saveAIConfig(c.env, await c.req.json())));
  app.post("/api/settings/ai/test", async (c) => {
    const { purpose } = z.object({ purpose: z.enum(["research", "content"]).default("research") }).parse(await c.req.json());
    if (!(await readAIConfig(c.env, purpose)).apiKey) fail("Add an API key before testing the connection.");
    const id = crypto.randomUUID(), time = now();
    await c.env.DB.prepare("INSERT INTO jobs(id,status,payload,created_at,updated_at) VALUES(?,'queued',?,?,?)")
      .bind(id, JSON.stringify({ kind: "connection-test", modelPurpose: purpose, angle: "API connection test" }), time, time)
      .run();
    return c.json({ id, status: "queued" }, 202);
  });
  app.get("/api/settings/prompts", async (c) =>
    c.json({ overrides: await readPromptOverrides(c.env), defaults: defaultPrompts, info: promptInfo }),
  );
  app.put("/api/settings/prompts", async (c) => {
    const { prompts } = z.object({ prompts: z.record(z.string()) }).parse(await c.req.json());
    return c.json({ overrides: await savePromptOverrides(c.env, prompts) });
  });

  // ---- Sessions ----
  app.get("/api/sessions", async (c) => c.json(await readSessions(c.env.DB)));
  app.post("/api/topics/generate", async (c) => {
    const request = topicRequestSchema.parse(await c.req.json());
    if (!(await readAIConfig(c.env)).apiKey) fail("Add an API key in Settings first.");
    const context = await snapshot(c.env, request);
    const id = crypto.randomUUID(), time = now();
    await c.env.DB.prepare("INSERT INTO jobs(id,status,payload,created_at,updated_at) VALUES(?,'queued',?,?,?)")
      .bind(
        id,
        JSON.stringify({ ...request, ...context, kind: "questions", purpose: request.kind, angle: request.guidance || "Suggest topics" }),
        time,
        time,
      )
      .run();
    return c.json({ id, status: "queued" }, 202);
  });
  app.post("/api/sessions", async (c) => {
    const request = sessionRequestSchema.parse(await c.req.json());
    if (!(await readAIConfig(c.env)).apiKey) fail("Add an API key in Settings first.");
    const context = await snapshot(c.env, request);
    if (request.kind === "writing") requireWritable(context);
    const time = now(), ids: string[] = [], statements: D1PreparedStatement[] = [];
    for (const topic of request.topics) {
      const id = crypto.randomUUID(), jobId = crypto.randomUUID();
      ids.push(id);
      const payload = {
        ...context,
        kind: request.kind,
        sessionId: id,
        productId: request.productId,
        lookId: request.lookId,
        topic,
        guidance: request.guidance,
        angle: topic.question || topic.title,
      };
      statements.push(
        c.env.DB.prepare("INSERT INTO jobs(id,status,payload,created_at,updated_at) VALUES(?,'queued',?,?,?)").bind(jobId, JSON.stringify(payload), time, time),
        c.env.DB.prepare(
          "INSERT INTO sessions(id,kind,product_id,look_id,topic,guidance,status,progress,job_id,created_at,updated_at) VALUES(?,?,?,?,?,?,'queued','Waiting for the runner',?,?,?)",
        ).bind(id, request.kind, request.productId || null, request.lookId || null, JSON.stringify(topic), request.guidance, jobId, time, time),
      );
    }
    await c.env.DB.batch(statements);
    return c.json({ ids, status: "queued" }, 202);
  });
  app.post("/api/sessions/:id/retry", async (c) => {
    const session = await c.env.DB.prepare("SELECT job_id FROM sessions WHERE id=? AND status='failed'").bind(c.req.param("id")).first<{ job_id: string }>();
    if (!session) fail("Only a failed session can be retried.");
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE jobs SET status='queued',error=NULL,claim_token=NULL,updated_at=? WHERE id=? AND status='failed'").bind(now(), session!.job_id),
      c.env.DB.prepare("UPDATE sessions SET status='queued',progress='Waiting for the runner',error=NULL,updated_at=? WHERE id=?").bind(now(), c.req.param("id")),
    ]);
    return c.json({ ok: true });
  });

  // Sessions whose thinking was done by an external AI (e.g. Claude over MCP), validated like runner output.
  app.post("/api/sessions/external", async (c) => {
    const body = externalSchema.parse(await c.req.json());
    const subject = body.kind === "styling" ? { lookId: body.lookId, productId: "" } : { lookId: body.lookId, productId: body.productId };
    if (!!subject.lookId === !!subject.productId) fail("Choose either a look or a product.");
    const context = await snapshot(c.env, subject);
    const time = now(), sessionId = crypto.randomUUID(), jobId = crypto.randomUUID();
    const statements: D1PreparedStatement[] = [];
    let result: Record<string, unknown>;
    if (body.kind === "styling") {
      validateStyling(body.report, context.catalogue.map((p) => p.id));
      result = { ...body.report, author: body.author };
    } else {
      requireWritable(context);
      const draft = checkedDraft(body.draft, context);
      const posts = postStatements(c.env, draft, { lookId: subject.lookId, productIds: context.products.map((p) => p.id) });
      statements.push(...posts.statements);
      result = { postIds: posts.ids, warnings: draft.warnings, author: body.author };
    }
    const payload = { kind: body.kind, source: "external", author: body.author, sessionId, ...subject, topic: body.topic, guidance: body.guidance, angle: body.topic.question || body.topic.title };
    statements.push(
      c.env.DB.prepare("INSERT INTO jobs(id,status,payload,result,created_at,updated_at) VALUES(?,'completed',?,?,?,?)").bind(
        jobId,
        JSON.stringify(payload),
        JSON.stringify(result),
        time,
        time,
      ),
      c.env.DB.prepare(
        "INSERT INTO sessions(id,kind,product_id,look_id,topic,guidance,status,progress,job_id,result,created_at,updated_at) VALUES(?,?,?,?,?,?,'completed','Ready for your review',?,?,?,?)",
      ).bind(sessionId, body.kind, subject.productId || null, subject.lookId || null, JSON.stringify(body.topic), body.guidance, jobId, JSON.stringify(result), time, time),
    );
    await c.env.DB.batch(statements);
    return c.json({ sessionId, jobId, ...result }, 201);
  });

  // ---- Runner protocol ----
  app.get("/api/runner/config", async (c) => {
    const purpose = z.enum(["research", "content"]).parse(c.req.query("purpose") ?? "research");
    const config = await readAIConfig(c.env, purpose);
    return c.json({ ...config, prompts: taskInstructions(await readPromptOverrides(c.env)) });
  });
  app.post("/api/runner/claim", async (c) => {
    const cutoff = new Date(Date.now() - 15 * 60000).toISOString();
    await c.env.DB.prepare(
      "UPDATE jobs SET status='failed',error='Runner stopped or timed out. Retry this job.',claim_token=NULL,updated_at=? WHERE status='running' AND updated_at<?",
    )
      .bind(now(), cutoff)
      .run();
    await c.env.DB.prepare(
      "UPDATE sessions SET status='failed',progress='Runner timed out',error='Runner stopped or timed out. Retry this session.',updated_at=? WHERE status='in_progress' AND job_id IN(SELECT id FROM jobs WHERE status='failed')",
    )
      .bind(now())
      .run();
    const row = await c.env.DB.prepare("SELECT id,payload FROM jobs WHERE status='queued' ORDER BY created_at LIMIT 1").first<{ id: string; payload: string }>();
    if (!row) return c.json({ job: null });
    const token = crypto.randomUUID();
    const r = await c.env.DB.prepare("UPDATE jobs SET status='running',claim_token=?,updated_at=? WHERE id=? AND status='queued'").bind(token, now(), row.id).run();
    if (r.meta.changes)
      await c.env.DB.prepare("UPDATE sessions SET status='in_progress',progress='Preparing API request',updated_at=? WHERE job_id=?").bind(now(), row.id).run();
    return c.json({ job: r.meta.changes ? { id: row.id, claimToken: token, payload: JSON.parse(row.payload) } : null });
  });
  app.post("/api/runner/:id/heartbeat", async (c) => {
    const body = z.object({ claimToken: z.string(), progress: z.string().max(200) }).parse(await c.req.json());
    const result = await c.env.DB.prepare("UPDATE jobs SET updated_at=? WHERE id=? AND status='running' AND claim_token=?")
      .bind(now(), c.req.param("id"), body.claimToken)
      .run();
    if (!result.meta.changes) throw new HTTPException(409, { message: "Job ownership expired" });
    await c.env.DB.prepare("UPDATE sessions SET status='in_progress',progress=?,updated_at=? WHERE job_id=?").bind(body.progress, now(), c.req.param("id")).run();
    return c.json({ ok: true });
  });
  app.post("/api/runner/:id/finish", async (c) => {
    const body = finishBodySchema.parse(await c.req.json());
    const row = await c.env.DB.prepare("SELECT id,payload FROM jobs WHERE id=? AND status='running' AND claim_token=?")
      .bind(c.req.param("id"), body.claimToken)
      .first<{ id: string; payload: string }>();
    if (!row) throw new HTTPException(409, { message: "Job is no longer owned by this runner" });
    const owned = "EXISTS(SELECT 1 FROM jobs WHERE id=? AND status='running' AND claim_token=?)";
    if (body.error) {
      await c.env.DB.batch([
        c.env.DB.prepare(`UPDATE sessions SET status='failed',progress='Needs attention',error=?,updated_at=? WHERE job_id=? AND ${owned}`).bind(
          body.error,
          now(),
          row.id,
          row.id,
          body.claimToken,
        ),
        c.env.DB.prepare("UPDATE jobs SET status='failed',error=?,claim_token=NULL,updated_at=? WHERE id=? AND claim_token=?").bind(body.error, now(), row.id, body.claimToken),
      ]);
      return c.json({ ok: true });
    }
    if (body.result === undefined) fail("Missing result");
    const payload = JSON.parse(row.payload);
    const extra = body.execution ? { execution: body.execution } : {};
    const statements: D1PreparedStatement[] = [];
    let sessionResult: Record<string, unknown>, jobResult: Record<string, unknown>;
    if (payload.kind === "connection-test") {
      jobResult = z.object({ ok: z.literal(true), model: z.string(), effort: z.string() }).strict().parse(body.result);
      sessionResult = jobResult;
    } else if (payload.kind === "questions") {
      jobResult = questionsResultSchema.parse(body.result);
      sessionResult = jobResult;
    } else if (payload.kind === "styling") {
      const report = stylingResultSchema.parse(body.result);
      validateStyling(report, payload.catalogue.map((p: { id: string }) => p.id));
      jobResult = sessionResult = report;
    } else {
      const draft = checkedDraft(body.result, payload as Snapshot);
      const posts = postStatements(c.env, draft, { lookId: payload.lookId || "", productIds: payload.products.map((p: { id: string }) => p.id) }, { jobId: row.id, claimToken: body.claimToken });
      statements.push(...posts.statements);
      sessionResult = { postIds: posts.ids, warnings: draft.warnings };
      jobResult = { postIds: posts.ids };
    }
    const time = now();
    if (payload.sessionId)
      statements.push(
        c.env.DB.prepare(`UPDATE sessions SET status='completed',progress='Ready for your review',result=?,error=NULL,updated_at=? WHERE job_id=? AND ${owned}`).bind(
          JSON.stringify({ ...sessionResult, ...extra }),
          time,
          row.id,
          row.id,
          body.claimToken,
        ),
      );
    statements.push(
      c.env.DB.prepare("UPDATE jobs SET status='completed',result=?,claim_token=NULL,updated_at=? WHERE id=? AND status='running' AND claim_token=?").bind(
        JSON.stringify({ ...jobResult, usage: body.usage ?? null, ...extra }),
        time,
        row.id,
        body.claimToken,
      ),
    );
    await c.env.DB.batch(statements);
    return c.json({ ok: true });
  });
}
