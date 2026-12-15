import { EncryptJWT, jwtDecrypt, base64url } from "jose";
import type { Provider } from "../provider";

/**
 * What the session cookie holds. The GitHub token never reaches the browser
 * in readable form: the whole payload is encrypted (JWE, A256GCM) with a key
 * derived from SESSION_SECRET, and the cookie is httpOnly.
 */
/**
 * "personal": signed in with read:user only, enough for a person's own wrap
 * from public data. "org": also granted read:org and repo, for dashboards.
 */
export type AccessLevel = "personal" | "org";

export interface SessionData {
  token: string;
  login: string;
  name: string | null;
  avatarUrl: string;
  access: AccessLevel;
  /** Where the token comes from. Missing on cookies from before GitLab sign-in, which are GitHub's. */
  provider?: Provider;
  /** The GitHub client (OAuth app or GitHub App) that issued the token. Missing on older cookies. */
  clientId?: string;
  /** When the session ends (unix seconds); the cookie outlives it so the token can be revoked then. */
  endsAt?: number;
}

const ALG = "dir";
const ENC = "A256GCM";

/**
 * The encryption key for one purpose. Sessions use no context (so existing cookies stay
 * valid); anything else sealed with the same secret passes its own, so one kind of
 * sealed value can never be read as another.
 */
export async function keyFrom(secret: string, context = ""): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(context ? `${context}\u0000${secret}` : secret));
  return new Uint8Array(digest);
}

export async function seal(data: SessionData, secret: string, maxAgeSeconds: number): Promise<string> {
  return new EncryptJWT({ ...data })
    .setProtectedHeader({ alg: ALG, enc: ENC })
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .encrypt(await keyFrom(secret));
}

/** Returns null for anything tampered with, expired or sealed with another secret. */
export async function unseal(value: string, secret: string): Promise<SessionData | null> {
  try {
    const { payload } = await jwtDecrypt(value, await keyFrom(secret), {
      keyManagementAlgorithms: [ALG],
      contentEncryptionAlgorithms: [ENC],
    });
    const { token, login, name, avatarUrl, access, provider, clientId, endsAt } = payload as Partial<SessionData>;
    if (typeof token !== "string" || typeof login !== "string" || typeof avatarUrl !== "string") return null;
    return {
      token,
      login,
      name: typeof name === "string" ? name : null,
      avatarUrl,
      access: access === "personal" ? "personal" : "org",
      ...(provider === "gitlab" ? { provider } : {}),
      ...(typeof clientId === "string" ? { clientId } : {}),
      ...(typeof endsAt === "number" ? { endsAt } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Whether a session's token came from the client this deployment signs in with now. After a switch
 * (say, from the OAuth app to the GitHub App) older tokens carry the old client's access, so they
 * must sign in again. Cookies from before sessions recorded their client only pass in OAuth mode,
 * the only mode that existed then.
 */
export function issuedByCurrentClient(data: SessionData, clientId: string, isGitHubApp: boolean): boolean {
  return data.clientId ? data.clientId === clientId : !isGitHubApp;
}

/** The provider a session's token belongs to: GitHub unless it says GitLab. */
export function providerOf(data: Pick<SessionData, "provider">): Provider {
  return data.provider === "gitlab" ? "gitlab" : "github";
}

/** Whether the session is over. Cookies from before sessions had an end count as over. */
export function sessionEnded(data: SessionData, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  return data.endsAt === undefined || nowSeconds >= data.endsAt;
}

/** Random value for the OAuth `state` parameter (CSRF protection). */
export function randomState(): string {
  return base64url.encode(crypto.getRandomValues(new Uint8Array(24)));
}
