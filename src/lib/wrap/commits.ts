import type { CommitKind } from "./types";

const CONVENTIONAL = /^\s*(feat|feature|fix|bugfix|hotfix|refactor|perf|test|tests|docs|doc|chore|build|ci|style|revert)(\([^)]*\))?!?:/i;

const PREFIX_KIND: Record<string, CommitKind> = {
  feat: "feat",
  feature: "feat",
  fix: "fix",
  bugfix: "fix",
  hotfix: "fix",
  refactor: "refactor",
  perf: "refactor",
  style: "refactor",
  test: "test",
  tests: "test",
  docs: "docs",
  doc: "docs",
  chore: "chore",
  build: "chore",
  ci: "chore",
  revert: "chore",
};

// Only used when a message has no conventional prefix. Order matters: a
// message is checked against fixes first, because "add null check" is a fix.
const FALLBACKS: [CommitKind, RegExp][] = [
  ["fix", /\b(fix(e[sd])?|fixing|bug|hotfix|resolve[sd]?|patch(ed)?|crash|broken|regression|typo)\b/i],
  ["test", /\b(tests?|spec|coverage)\b/i],
  ["docs", /\b(readme|docs?|documentation|changelog)\b/i],
  ["refactor", /\b(refactor(ed|ing)?|clean ?up|rename[sd]?|simplif(y|ied)|restructure[sd]?)\b/i],
  ["chore", /\b(bump|upgrade|dependenc(y|ies)|merge branch|version|lint|format)\b/i],
  ["feat", /\b(add(ed|s)?|implement(ed|s)?|introduc(e|ed|es)|create[sd]?|new|support|enable[sd]?|allow)\b/i],
];

/**
 * Classifies a commit by its message. A conventional-commit prefix always
 * wins, so "feat: correct the bond" is a feature even though it says "correct".
 */
export function classifyCommit(message: string): CommitKind {
  const headline = message.split("\n", 1)[0] ?? "";
  const prefix = CONVENTIONAL.exec(headline);
  if (prefix) return PREFIX_KIND[prefix[1].toLowerCase()] ?? "other";
  for (const [kind, pattern] of FALLBACKS) {
    if (pattern.test(headline)) return kind;
  }
  return "other";
}

/** Drops a conventional prefix for display: "feat(api): add x" becomes "add x". */
export function stripConventionalPrefix(message: string): string {
  const headline = message.split("\n", 1)[0] ?? "";
  return headline.replace(CONVENTIONAL, "").trim() || headline.trim();
}
