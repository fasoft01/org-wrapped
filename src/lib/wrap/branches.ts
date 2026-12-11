/**
 * Working out which branch of a repository is production and which is where
 * day-to-day work lands. Teams name these differently, so both lists are
 * configurable (PRODUCTION_BRANCHES, DEV_BRANCHES), checked in order.
 */
export interface BranchNames {
  production: string[];
  development: string[];
}

export const DEFAULT_BRANCH_NAMES: BranchNames = {
  production: ["production", "prod", "main", "master"],
  development: ["dev", "develop", "development", "staging"],
};

export interface ResolvedBranches {
  production: string | null;
  development: string | null;
}

/**
 * Production is the first configured production name the repo has, else its
 * default branch. Development is the first configured development name, else
 * the default branch when that isn't production (a repo whose default is
 * `main` but releases from `production`), else null: a single-branch repo
 * where everything merged is live.
 */
export function resolveBranches(
  branches: string[],
  defaultBranch: string | null,
  names: BranchNames = DEFAULT_BRANCH_NAMES,
): ResolvedBranches {
  const byLower = new Map(branches.map((b) => [b.toLowerCase(), b]));
  const find = (candidates: string[]) => candidates.map((c) => byLower.get(c.toLowerCase())).find(Boolean) ?? null;

  const production = find(names.production) ?? defaultBranch;
  let development = find(names.development) ?? (defaultBranch !== production ? defaultBranch : null);
  if (development === production) development = null;
  return { production, development };
}

/** Whether a pull request's target branch counts as production for this repo. */
export function isProductionBranch(base: string | undefined, resolved: string | null, names: BranchNames = DEFAULT_BRANCH_NAMES): boolean {
  if (!base) return false;
  if (resolved) return base === resolved;
  return names.production.some((n) => n.toLowerCase() === base.toLowerCase());
}
