/**
 * IP guardrail stub.
 *
 * Today this function NEVER blocks a request: it logs a warning and returns
 * `allowed: true`. It exists as the single hook where a future public-share
 * feature must reject brand-heavy prompts (or route them to a manual review),
 * before a set can ever be exposed outside its creator + invited room.
 *
 * Private builds are safe to generate because they are only reachable with a
 * creator key or a room invite code. The filter becomes load-bearing the day a
 * "publish to the public gallery" button is added — do not add that button
 * without turning `blocked` into a real rejection here.
 */
export const BRAND_TERMS = [
  "lego",
  "legoland",
  "duplo",
  "minifigure",
  "bionicle",
  "disney",
  "pixar",
  "marvel",
  "avengers",
  "spider-man",
  "spiderman",
  "star wars",
  "jedi",
  "pokemon",
  "pikachu",
  "nintendo",
  "mario",
  "minecraft",
  "fortnite",
  "barbie",
  "hello kitty",
  "harry potter",
  "hogwarts",
];

export interface BrandFilterResult {
  /** Always true today; future public sharing will return false. */
  allowed: boolean;
  /** True when a brand-heavy term was found. */
  flagged: boolean;
  warnings: string[];
}

export function brandHeavyFilter(text: string): BrandFilterResult {
  const normalized = ` ${text.toLowerCase()} `;
  const hits = BRAND_TERMS.filter((term) =>
    normalized.includes(` ${term} `) ||
    normalized.includes(` ${term},`) ||
    normalized.includes(` ${term}.`) ||
    normalized.includes(` ${term}!`) ||
    normalized.includes(` ${term}?`)
  );
  if (hits.length > 0) {
    console.warn(
      `[brandHeavyFilter] stub flagged ${hits.join(", ")} in a private prompt. ` +
        "Allowed today; future public sharing must block or review this set."
    );
  }
  return {
    allowed: true,
    flagged: hits.length > 0,
    warnings: hits.map(
      (term) => `“${term}” is brand-related; this build stays private.`
    ),
  };
}
