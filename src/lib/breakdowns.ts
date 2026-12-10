import type { Breakdown, BreakdownEdit, BreakdownPart } from './progress';

/** Letters only (and digits), lowercased: used to check that the parts spell the word. */
export const lettersOnly = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Do the parts join back into the word? Case, hyphens and slashes are ignored. Linking letters
 * count when present ("Öffnung + s + Zeit") but the check also passes without them.
 */
export function joinsToWord(lemma: string, parts: BreakdownPart[]): boolean {
  const target = lettersOnly(lemma);
  const withLinks = lettersOnly(parts.map((p) => p.part).join(''));
  const withoutLinks = lettersOnly(parts.filter((p) => p.type !== 'linking').map((p) => p.part).join(''));
  return withLinks === target || withoutLinks === target;
}

export function articleRule(lemma: string, article: string, parts: BreakdownPart[]): string | undefined {
  const last = [...parts].reverse().find((p) => p.type !== 'linking');
  if (!last?.article || !article) return undefined;
  return `The last part decides the article: ${last.article} ${last.part} → ${article} ${lemma}.`;
}

/** Generated breakdowns overlaid with the user's edits (edits win; null = deleted). */
export function effectiveBreakdown(
  id: string,
  generated: Record<string, Breakdown>,
  edits: Map<string, BreakdownEdit>,
): Breakdown | null {
  const e = edits.get(id);
  if (e) return e.breakdown;
  return generated[id] ?? null;
}

/** Parse a quick edit string "Einzimmer + -s- + Wohnung" into parts (meanings filled by caller). */
export function splitPartsText(text: string): string[] {
  return text.split('+').map((s) => s.trim()).filter(Boolean);
}
