import { describe, expect, it } from "vitest";
import { avatarSourceAllowed, proxiedAvatar, upstreamAvatar } from "./avatar";

describe("avatar proxy", () => {
  const gitlab = "https://gitlab.example.com";

  it("fetches only from the configured GitLab and Gravatar", () => {
    expect(avatarSourceAllowed("https://gitlab.example.com/uploads/-/system/user/avatar/7/a.png", gitlab)).toBe(true);
    expect(avatarSourceAllowed("https://secure.gravatar.com/avatar/abc?s=80&d=identicon", gitlab)).toBe(true);
    expect(avatarSourceAllowed("https://secure.gravatar.com/anything-else", gitlab)).toBe(false);
    expect(avatarSourceAllowed("https://gitlab.example.com.evil.test/a.png", gitlab)).toBe(false);
    expect(avatarSourceAllowed("http://gitlab.example.com/a.png", gitlab)).toBe(false);
    expect(avatarSourceAllowed("https://user:pw@gitlab.example.com/a.png", gitlab)).toBe(false);
    expect(avatarSourceAllowed("http://169.254.169.254/latest/meta-data", gitlab)).toBe(false);
    expect(avatarSourceAllowed("not a url", gitlab)).toBe(false);
    // Without GitLab sign-in, only Gravatar.
    expect(avatarSourceAllowed("https://gitlab.example.com/a.png", null)).toBe(false);
  });

  it("stays inside a GitLab served from a sub-path", () => {
    const sub = "https://example.com/gitlab";
    expect(avatarSourceAllowed("https://example.com/gitlab/uploads/a.png", sub)).toBe(true);
    expect(avatarSourceAllowed("https://example.com/gitlabx/a.png", sub)).toBe(false);
    expect(avatarSourceAllowed("https://example.com/other/a.png", sub)).toBe(false);
  });

  it("hands the share card the original address back", () => {
    const original = "https://gitlab.example.com/uploads/a.png?width=96";
    expect(upstreamAvatar(proxiedAvatar(original))).toBe(original);
    expect(upstreamAvatar(`${proxiedAvatar(original)}&s=240`)).toBe(original);
    expect(upstreamAvatar("https://avatars.githubusercontent.com/u/1")).toBe("https://avatars.githubusercontent.com/u/1");
  });
});
