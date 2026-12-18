import {
  draftResultSchema,
  hasDisclosure,
  limitFor,
  linksInText,
  platforms,
  singleSegment,
  urlsIn,
  weightedLength,
  type DraftResult,
  type Platform,
} from "./model.ts";

/**
 * Measured problems in a draft. Empty means it can be saved. `only` limits the check to some
 * platforms (captions written in the app for the platforms the user ticked).
 */
export function writingContractIssues(
  result: Pick<DraftResult, "pinterestLink"> & Partial<Record<Platform, string[]>>,
  affiliateUrls: string[],
  only: readonly Platform[] = platforms,
) {
  const issues: string[] = [];
  const allowed = new Set(affiliateUrls);
  for (const platform of only) {
    const segments = result[platform] ?? [];
    if (!segments.length) issues.push(`${platform}: write the caption.`);
    if (singleSegment(platform) && segments.length > 1) issues.push(`${platform}: write exactly one caption.`);
    if ((platform === "x" || platform === "threads") && segments.length > 4)
      issues.push(`${platform}: use at most four segments.`);
    segments.forEach((text, index) => {
      const length = weightedLength(text, platform);
      const limit = limitFor(platform);
      if (length > limit)
        issues.push(`${platform}: shorten segment ${index + 1} from ${length} to at most ${limit} characters (remove at least ${length - limit}).`);
    });
    const links = segments.flatMap(urlsIn);
    if (linksInText(platform)) {
      if (links.some((u) => !allowed.has(u))) issues.push(`${platform}: use only the exact affiliate URLs of the linked products, unmodified.`);
      if (!links.length) issues.push(`${platform}: include at least one product affiliate URL.`);
      if (!segments.some((t) => urlsIn(t).length && hasDisclosure(t)))
        issues.push(`${platform}: put a clear afiliasi disclosure in a segment that has a link.`);
    } else {
      if (links.length) issues.push(`${platform}: do not put URLs in the text; links there are not clickable.`);
      if (!segments.some(hasDisclosure)) issues.push(`${platform}: add a clear afiliasi disclosure.`);
    }
  }
  if (only.includes("pinterest") && !allowed.has(result.pinterestLink)) issues.push("pinterestLink must be one of the linked products' exact affiliate URLs.");
  return issues;
}

export function writingBudgets(affiliateUrls: string[]) {
  const longest = affiliateUrls.reduce((a, b) => (b.length > a.length ? b : a), "");
  return Object.fromEntries(
    platforms.map((platform) => [
      platform,
      {
        segmentLimit: limitFor(platform),
        segments: platform === "x" || platform === "threads" ? "1-4" : "exactly 1",
        linksInText: linksInText(platform),
        ...(linksInText(platform)
          ? {
              longestLinkLength: weightedLength(longest, platform),
              remainingWithDisclosureAndOneLink: limitFor(platform) - weightedLength("Link afiliasi: " + longest, platform),
            }
          : { linkNote: platform === "pinterest" ? "Put the link in pinterestLink, not in the text." : "Point to the TikTok Shop showcase (keranjang kuning) or link in bio; no URLs." }),
      },
    ]),
  );
}

export function parseWritingCandidate(value: unknown) {
  return draftResultSchema.parse(value);
}
export function validateWritingResult(value: unknown, affiliateUrls: string[]) {
  const result = parseWritingCandidate(value);
  const issues = writingContractIssues(result, affiliateUrls);
  if (issues.length) throw new Error("Draft contract check failed: " + issues.join(" "));
  return result;
}
