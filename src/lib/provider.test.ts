import { describe, expect, it } from "vitest";
import { providerWords, signInHint } from "./provider";

describe("providerWords", () => {
  it("speaks GitLab's language on GitLab wraps", () => {
    expect(providerWords("12 PRs merged", "gitlab")).toBe("12 MRs merged");
    expect(providerWords("Pull requests", "gitlab")).toBe("Merge requests");
    expect(providerWords("You reviewed 3 pull requests. Open the PR.", "gitlab")).toBe("You reviewed 3 merge requests. Open the MR.");
    expect(providerWords("The 4,000-Line PR", "gitlab")).toBe("The 4,000-Line MR");
    expect(providerWords("12 happened in private repos. GitHub counts them.", "gitlab")).toBe(
      "12 happened in private projects. GitLab counts them.",
    );
  });

  it("leaves GitHub text, and words that merely contain PR, alone", () => {
    expect(providerWords("12 PRs merged", "github")).toBe("12 PRs merged");
    expect(providerWords("PRODUCTION and APRIL", "gitlab")).toBe("PRODUCTION and APRIL");
  });

  it("tells share-link recipients how to sign in", () => {
    expect(signInHint("gitlab", "bob")).toBe("sign in with GitLab as @bob");
    expect(signInHint("github")).toBe("sign in with GitHub, choosing organization access");
  });
});
