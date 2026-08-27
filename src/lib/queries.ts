import type { Country } from "./countries";

/**
 * Search phrasings that all tend to surface long-form travel footage. One is
 * picked at random per request so the same country yields a different pool on
 * a repeat visit — and each phrasing gets its own cache entry.
 */
export const KEYWORDS = [
  "travel vlog",
  "walking tour 4k",
  "travel guide",
  "things to do in",
  "city tour",
  "road trip",
] as const;

export function randomKeyword(): string {
  return KEYWORDS[Math.floor(Math.random() * KEYWORDS.length)];
}

export function buildQuery(country: Country, keyword: string): string {
  return `${country.name} ${keyword}`;
}
