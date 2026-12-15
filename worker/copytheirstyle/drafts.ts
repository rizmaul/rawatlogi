// Drafts written by the user's own LLM (over MCP) are saved here: one draft per platform,
// validated like everything else (exact affiliate URLs, disclosure, lengths). No AI runs here.
import type { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { draftResultSchema, platforms, postSchema, type Look, type Product } from "../../shared/copytheirstyle/model";
import { validateWritingResult } from "../../shared/copytheirstyle/writing";
import { fail, get, now, type StyleEnv } from "./db";

/** The products a post about this look or product may link: a look's linked pieces, or the product itself. */
export async function subjectProducts(env: StyleEnv, subject: { lookId?: string; productId?: string }) {
  if (subject.lookId) {
    const look = await get<Look>(env.DB, subject.lookId, "look");
    const ids = [...new Set(look.data.pieces.map((p) => p.productId).filter(Boolean))];
    return Promise.all(ids.map((id) => get<Product>(env.DB, id, "product")));
  }
  return [await get<Product>(env.DB, subject.productId!, "product")];
}

const bodySchema = z.object({
  lookId: z.string().trim().default(""),
  productId: z.string().trim().default(""),
  draft: draftResultSchema,
});

export function registerDraftRoutes(app: Hono<{ Bindings: StyleEnv }>) {
  app.post("/api/drafts", async (c) => {
    const body = bodySchema.parse(await c.req.json());
    if (!!body.lookId === !!body.productId) fail("Choose either a look or a product.");
    const products = await subjectProducts(c.env, body);
    if (!products.length) fail("Link at least one product to this look before writing about it.");
    if (products.some((p) => !p.data.confirmed)) fail("Confirm every linked product before saving drafts.");
    let draft;
    try {
      draft = validateWritingResult(body.draft, products.map((p) => p.data.affiliateUrl));
    } catch (e) {
      throw new HTTPException(400, { message: (e as Error).message });
    }
    const time = now();
    const postIds = platforms.map(() => crypto.randomUUID());
    await c.env.DB.batch(
      platforms.map((platform, i) =>
        c.env.DB.prepare("INSERT INTO records(id,kind,data,created_at,updated_at) VALUES(?,'post',?,?,?)").bind(
          postIds[i],
          JSON.stringify(
            postSchema.parse({
              lookId: body.lookId,
              productIds: products.map((p) => p.id),
              title: draft.title,
              platform,
              segments: draft[platform],
              headline: platform === "pinterest" ? draft.headline : "",
              linkUrl: platform === "pinterest" ? draft.pinterestLink : "",
              status: "draft",
              warnings: draft.warnings,
              aesthetic: draft.aesthetic ?? null,
              series: draft.series ?? null,
            }),
          ),
          time,
          time,
        ),
      ),
    );
    return c.json({ postIds, warnings: draft.warnings }, 201);
  });
}
