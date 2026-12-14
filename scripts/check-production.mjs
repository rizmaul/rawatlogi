import { readFileSync } from "node:fs";
import ts from "typescript";

// TypeScript's JSON parser accepts Wrangler's comments and trailing commas.
const parsed = ts.parseConfigFileTextToJson(
  "wrangler.jsonc",
  readFileSync("wrangler.jsonc", "utf8"),
);
if (parsed.error) throw new Error("Invalid wrangler.jsonc");
const prod = parsed.config.env?.production;
const errors = [];
const real = (value) =>
  typeof value === "string" && value.length > 0 && !/REPLACE/i.test(value);
if (prod?.vars?.APP_MODE !== "production")
  errors.push("APP_MODE must be production");
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
// Every app needs its own provisioned database and bucket.
for (const [app, dbBinding, bucketBinding] of [
  ["Rawatlogi", "RAWATLOGI_DB", "RAWATLOGI_BUCKET"],
  ["Copy Their Style", "COPYTHEIRSTYLE_DB", "COPYTHEIRSTYLE_BUCKET"],
]) {
  const db = prod?.d1_databases?.find((binding) => binding.binding === dbBinding);
  const id = db?.database_id ?? "";
  if (!uuid.test(id) || /^0{8}-/.test(id))
    errors.push(`${app}: set production ${dbBinding} database_id to the provisioned D1 UUID`);
  if (
    !prod?.r2_buckets?.some(
      (binding) => binding.binding === bucketBinding && real(binding.bucket_name),
    )
  )
    errors.push(`${app}: set production ${bucketBinding} bucket_name`);
}
const ids = (prod?.d1_databases ?? []).map((binding) => binding.database_id);
if (new Set(ids).size !== ids.length)
  errors.push("Each app must use a different D1 database");
if (errors.length) {
  console.error(
    "Production configuration is incomplete:\n" +
      errors.map((error) => `- ${error}`).join("\n"),
  );
  process.exit(1);
}
console.log(
  "Production configuration is ready. Ensure resources and Worker secrets exist before deploying.",
);
