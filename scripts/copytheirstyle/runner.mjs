// Copy Their Style AI job runner (npm run runner:style). Separate from Rawatlogi's runner:
// its own API prefix, its own runner token, and this app's own AI settings and prompts.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { runJobPool } from "./job-pool.mjs";
import { callAI, modelPurposeForJob } from "../../shared/copytheirstyle/ai.ts";
import { schemas } from "../../shared/copytheirstyle/tasks.ts";
import { taskInstructions } from "../../shared/copytheirstyle/prompts.ts";
import { generateWritingDraft } from "./writing-flow.mjs";

const api = (process.env.STUDIO_API_URL || "http://127.0.0.1:8787") + "/api/copytheirstyle";
if (!["localhost", "127.0.0.1"].includes(new URL(api).hostname)) throw new Error("The local runner only connects to loopback.");
const vars = await readFile(resolve(".dev.vars"), "utf8").catch(() => "");
const token = process.env.COPYTHEIRSTYLE_RUNNER_TOKEN || vars.match(/^COPYTHEIRSTYLE_RUNNER_TOKEN\s*=\s*"?([^"\r\n]+)"?/m)?.[1];
if (!token) throw new Error("Run npm run setup first.");

async function request(path, data, method = data === undefined ? "GET" : "POST") {
  const r = await fetch(api + path, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(60000),
  });
  const value = await r.json();
  if (!r.ok) throw new Error(value.error || `Local API returned ${r.status}`);
  return value;
}
const shutdown = new AbortController();
const controllers = new Set();
for (const name of ["SIGINT", "SIGTERM"])
  process.on(name, () => {
    shutdown.abort();
    for (const controller of controllers) controller.abort();
  });
console.log("Copy Their Style runner ready.");

async function processJob(job) {
  const activeController = new AbortController();
  controllers.add(activeController);
  let progress = "Preparing API request";
  let execution;
  const beat = () =>
    request(`/runner/${job.id}/heartbeat`, {
      claimToken: job.claimToken,
      progress: (execution ? `${execution.purpose === "content" ? "Content" : "Styling"} | ${execution.model} | ${progress}` : progress).slice(0, 200),
    });
  const heartbeat = setInterval(() => void beat().catch(() => {}), 20000);
  const usage = [];
  const retryOptions = {
    onRetry: async ({ retry, maxRetries, delayMs }) => {
      progress = `Gateway timeout: retry ${retry} of ${maxRetries} in ${delayMs / 1000}s`;
      console.log(progress);
      await beat().catch(() => {});
    },
  };
  try {
    const payload = job.payload;
    const purpose = modelPurposeForJob(payload);
    const { prompts, ...config } = await request("/runner/config?purpose=" + purpose);
    const instructions = { ...taskInstructions(), ...(prompts ?? {}) };
    execution = { purpose, model: config.model, effort: config.effort };
    const kind = payload.kind;
    if (kind === "connection-test") {
      progress = "Testing provider connection";
      await beat();
      const answer = await callAI(
        { ...config, maxOutputTokens: 4096 },
        instructions.connectionTest,
        { test: true },
        { type: "object", additionalProperties: false, properties: { ok: { type: "boolean" } }, required: ["ok"] },
        fetch,
        activeController.signal,
        retryOptions,
      );
      if (answer.result?.ok !== true) throw new Error("The provider replied but the connectivity test did not match the expected result.");
      await request(`/runner/${job.id}/finish`, { claimToken: job.claimToken, result: { ok: true, model: config.model, effort: config.effort }, usage: answer.usage, execution });
      return;
    }
    const context = {
      look: payload.look,
      products: payload.products,
      catalogue: payload.catalogue,
      topic: payload.topic ?? { title: payload.angle },
      guidance: payload.guidance ?? payload.angle ?? "",
    };
    const generate = async (type, input) => {
      const answer = await callAI(config, instructions[type], input, schemas[type], fetch, activeController.signal, retryOptions);
      usage.push({ step: type, purpose, usage: answer.usage, execution, model: answer.model, effort: answer.effort });
      return answer.result;
    };
    let result;
    if (kind === "questions") {
      progress = "Generating topic suggestions";
      await beat();
      result = await generate("questions", { ...context, purpose: payload.purpose });
    } else if (kind === "styling") {
      progress = "Breaking down the look and matching products";
      await beat();
      result = await generate("styling", context);
    } else {
      result = await generateWritingDraft({
        context,
        generate,
        progress: async (message) => {
          progress = message;
          await beat();
        },
      });
    }
    await request(`/runner/${job.id}/finish`, { claimToken: job.claimToken, result, usage, execution });
    console.log(`${kind} job completed. Results are in the dashboard.`);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Generation failed";
    console.error(message);
    await request(`/runner/${job.id}/finish`, { claimToken: job.claimToken, error: message.slice(0, 1800) }).catch(() => {});
  } finally {
    clearInterval(heartbeat);
    controllers.delete(activeController);
  }
}

let warned = false;
await runJobPool({
  signal: shutdown.signal,
  getConcurrency: async () => (await request("/settings/ai")).workerConcurrency ?? 3,
  claim: async () => {
    const { job } = await request("/runner/claim", {});
    warned = false;
    return job;
  },
  process: processJob,
  onError: (error) => {
    if (!warned) console.error("Waiting for the local API. " + (error instanceof Error ? error.message : "Connection failed"));
    warned = true;
  },
});
