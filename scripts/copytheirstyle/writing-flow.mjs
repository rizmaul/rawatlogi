// Two-pass draft (writer, then editor) with one repair pass for measured contract issues.
import { parseWritingCandidate, validateWritingResult, writingBudgets, writingContractIssues } from "../../shared/copytheirstyle/writing.ts";

export const writingPromptVersion = "2026-12-14-copytheirstyle-v1";

export async function generateWritingDraft({ context, generate, progress = async () => {} }) {
  const urls = context.products.map((p) => p.affiliateUrl);
  if (!urls.length) throw new Error("Link at least one product before writing.");
  const platformBudgets = writingBudgets(urls);
  const input = { ...context, catalogue: undefined, platformBudgets };
  await progress("Writing a first draft for five platforms");
  const candidateDraft = parseWritingCandidate(await generate("writing", input));
  await progress("Editing for voice, honesty and platform limits");
  let edited = parseWritingCandidate(
    await generate("writingEdit", { ...input, candidateDraft, contractIssues: writingContractIssues(candidateDraft, urls), promptVersion: writingPromptVersion }),
  );
  const issues = writingContractIssues(edited, urls);
  if (issues.length) {
    await progress("Repairing links, disclosure or length issues");
    edited = parseWritingCandidate(
      await generate("writingEdit", { ...input, candidateDraft: edited, contractIssues: issues, repairOnly: true, promptVersion: writingPromptVersion }),
    );
  }
  const final = validateWritingResult(edited, urls);
  final.warnings = [...new Set([...candidateDraft.warnings, ...final.warnings])].slice(0, 30);
  return final;
}
