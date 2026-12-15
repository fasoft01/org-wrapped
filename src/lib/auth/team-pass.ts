import { EncryptJWT, jwtDecrypt } from "jose";
import type { Provider } from "../provider";
import { keyFrom, providerOf } from "./seal";

/**
 * A team pass: an org owner lets one named member see the team dashboard with names,
 * for a while, on a deployment where only owners normally can. Nothing is stored:
 * the pass is the link itself, encrypted with SESSION_SECRET under its own key.
 *
 * A pass names its recipient, so a forwarded link is useless to anyone else, and it
 * only ever widens what that member sees with their own GitHub access: data still
 * comes from their sign-in, so repositories they can't read stay out.
 */
export interface TeamPass {
  /** Organization login, lowercase. */
  org: string;
  /** Recipient's GitHub login, lowercase. */
  to: string;
  /** The owner who shared it, as typed on GitHub. */
  by: string;
  /** When it stops working, in seconds since the epoch. */
  expiresAt: number;
  /**
   * Whose organization and usernames these are. Missing on passes from before GitLab sign-in,
   * which are GitHub's. A GitLab group's pass never opens a GitHub organization of the same name.
   */
  provider?: Provider;
}

/** How long a pass can last, in days. The first is the default. */
export const PASS_DAYS = [30, 7, 90] as const;
export type PassDays = (typeof PASS_DAYS)[number];

const CONTEXT = "org-wrapped/team-pass";
const TYPE = "team-pass";
const ALG = "dir";
const ENC = "A256GCM";

export async function sealPass(pass: Omit<TeamPass, "expiresAt">, secret: string, maxAgeSeconds: number): Promise<string> {
  const provider = pass.provider === "gitlab" ? { provider: "gitlab" } : {};
  return new EncryptJWT({ typ: TYPE, org: pass.org.toLowerCase(), to: pass.to.toLowerCase(), by: pass.by, ...provider })
    .setProtectedHeader({ alg: ALG, enc: ENC })
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .encrypt(await keyFrom(secret, CONTEXT));
}

/** Returns null for anything tampered with, expired, sealed with another secret or not a pass. */
export async function unsealPass(value: string, secret: string): Promise<TeamPass | null> {
  try {
    const { payload } = await jwtDecrypt(value, await keyFrom(secret, CONTEXT), {
      keyManagementAlgorithms: [ALG],
      contentEncryptionAlgorithms: [ENC],
    });
    const { typ, org, to, by, exp, provider } = payload as Record<string, unknown>;
    if (typ !== TYPE || typeof org !== "string" || typeof to !== "string" || typeof by !== "string" || typeof exp !== "number") {
      return null;
    }
    return { org, to, by, expiresAt: exp, ...(provider === "gitlab" ? { provider: "gitlab" as const } : {}) };
  } catch {
    return null;
  }
}

/**
 * The cookie that keeps a claimed pass for one organization. GitHub logins are letters, digits and
 * hyphens; GitLab group paths add dots, underscores and "~" (between subgroups), all fine in a name.
 */
export function passCookieName(org: string, provider: Provider = "github"): string {
  return `ow_pass_${provider === "gitlab" ? "gl_" : ""}${org.toLowerCase()}`;
}

/** Whether `pass` lets `viewerLogin`, signed in with `provider`, see `orgLogin`'s team. */
export function passGrants(pass: TeamPass | null, orgLogin: string, viewerLogin: string, provider: Provider = "github"): boolean {
  return !!pass && providerOf(pass) === provider && pass.org === orgLogin.toLowerCase() && pass.to === viewerLogin.toLowerCase();
}
