import { z } from "zod";
import { matchLevelKeys, type MatchLevel } from "./brand.ts";
import type { AIExecution } from "../ai.ts";

export const topicSchema = z.object({
  title: z.string().trim().min(3).max(300),
  question: z.string().trim().max(2000).default(""),
  // Styling topics: marketplace search keywords for missing pieces. Writing topics: empty.
  searchQuery: z.string().trim().max(300).default(""),
  rationale: z.string().trim().max(2000).default(""),
});
export const questionsResultSchema = z
  .object({
    topics: z.array(topicSchema).min(1).max(10),
    warnings: z.array(z.string().max(2000)).max(20),
  })
  .strict();

// A styling session breaks a look into pieces and matches each to catalogue products.
export const stylingResultSchema = z
  .object({
    summary: z.string().min(1).max(20000),
    pieces: z
      .array(
        z
          .object({
            piece: z.string().min(1).max(200),
            productIds: z.array(z.string()).max(5),
            match: z.enum([...(matchLevelKeys as [MatchLevel, ...MatchLevel[]]), "none"]),
            note: z.string().max(1000),
          })
          .strict(),
      )
      .max(15),
    shoppingList: z
      .array(
        z
          .object({
            piece: z.string().min(1).max(200),
            searchQuery: z.string().min(1).max(200),
            why: z.string().max(1000),
          })
          .strict(),
      )
      .max(15),
    warnings: z.array(z.string().max(3000)).max(20),
  })
  .strict();

const subject = {
  productId: z.string().trim().default(""),
  lookId: z.string().trim().default(""),
};
export const sessionRequestSchema = z
  .object({
    kind: z.enum(["styling", "writing"]),
    ...subject,
    guidance: z.string().trim().max(4000).default(""),
    topics: z.array(topicSchema).min(1).max(10),
  })
  .superRefine((v, ctx) => subjectIssue(v, ctx));
export const topicRequestSchema = z
  .object({ kind: z.enum(["styling", "writing"]), ...subject, guidance: z.string().trim().max(4000).default("") })
  .superRefine((v, ctx) => subjectIssue(v, ctx));
function subjectIssue(v: { kind: string; productId: string; lookId: string }, ctx: z.RefinementCtx) {
  if (!!v.productId === !!v.lookId) ctx.addIssue({ code: "custom", message: "Choose either a look or a product" });
  if (v.kind === "styling" && !v.lookId) ctx.addIssue({ code: "custom", message: "Styling sessions work on a look" });
}

export type Topic = z.infer<typeof topicSchema>;
export type SessionKind = "styling" | "writing";
export type SessionStatus = "queued" | "in_progress" | "completed" | "failed";
export type StylingReport = z.infer<typeof stylingResultSchema>;
export type TopicSession = {
  id: string;
  kind: SessionKind;
  productId: string | null;
  lookId: string | null;
  topic: Topic;
  guidance: string;
  status: SessionStatus;
  progress: string;
  jobId: string;
  result: ((StylingReport | { postIds: string[]; warnings?: string[] }) & { execution?: AIExecution; author?: string }) | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};
