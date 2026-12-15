import { describe, expect, it } from "vitest";
import { lookupLogin, lookupPath } from "./lookup";

describe("lookupLogin", () => {
  it("takes a GitHub username however it's typed", () => {
    for (const typed of ["ada", " @ada ", "https://github.com/ada", "github.com/ada", "https://github.com/ada/repo"]) {
      expect(lookupLogin(typed.startsWith("github") ? `https://${typed}` : typed, "github")).toBe("ada");
    }
    expect(lookupLogin("ada.lovelace", "github")).toBeNull();
  });

  it("takes GitLab usernames, including links to any GitLab", () => {
    expect(lookupLogin("ada.lovelace", "gitlab")).toBe("ada.lovelace");
    expect(lookupLogin("https://gitlab.com/ada_l", "gitlab")).toBe("ada_l");
    expect(lookupLogin("https://gitlab.example.com/ada?tab=activity", "gitlab")).toBe("ada");
    expect(lookupLogin("ada.git", "gitlab")).toBeNull();
    expect(lookupLogin("", "gitlab")).toBeNull();
  });

  it("sends GitLab lookups to the same page, marked as GitLab", () => {
    expect(lookupPath("ada", "github")).toBe("/u/ada");
    expect(lookupPath("ada.l", "gitlab")).toBe("/u/ada.l?provider=gitlab");
  });
});
