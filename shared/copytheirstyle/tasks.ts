// JSON schemas sent to the AI provider (strict json_schema) and shown to MCP clients.
import { aestheticKeys, seriesKeys } from "./brand.ts";

const strings = { type: "array", items: { type: "string" } };
const topic = {
  type: "object",
  additionalProperties: false,
  required: ["title", "question", "searchQuery", "rationale"],
  properties: {
    title: { type: "string" },
    question: { type: "string" },
    searchQuery: { type: "string" },
    rationale: { type: "string" },
  },
};
const writing = {
  type: "object",
  additionalProperties: false,
  required: ["title", "headline", "pinterestLink", "x", "threads", "facebook", "pinterest", "tiktok", "warnings", "aesthetic", "series"],
  properties: {
    title: { type: "string" },
    headline: { type: "string" },
    pinterestLink: { type: "string" },
    x: strings,
    threads: strings,
    facebook: strings,
    pinterest: strings,
    tiktok: strings,
    warnings: strings,
    aesthetic: { type: "string", enum: aestheticKeys },
    series: { type: "string", enum: seriesKeys },
  },
};
export const schemas: Record<string, Record<string, unknown>> = {
  questions: {
    type: "object",
    additionalProperties: false,
    required: ["topics", "warnings"],
    properties: { topics: { type: "array", minItems: 1, maxItems: 10, items: topic }, warnings: strings },
  },
  styling: {
    type: "object",
    additionalProperties: false,
    required: ["summary", "pieces", "shoppingList", "warnings"],
    properties: {
      summary: { type: "string" },
      pieces: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["piece", "productIds", "match", "note"],
          properties: {
            piece: { type: "string" },
            productIds: strings,
            match: { type: "string", enum: ["exact", "similar", "none"] },
            note: { type: "string" },
          },
        },
      },
      shoppingList: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["piece", "searchQuery", "why"],
          properties: { piece: { type: "string" }, searchQuery: { type: "string" }, why: { type: "string" } },
        },
      },
      warnings: strings,
    },
  },
  writing,
  writingEdit: writing,
};
