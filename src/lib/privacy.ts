/**
 * Leaderboards for people without team access: they see their own row, and
 * everyone else's numbers without who they belong to. Masking happens on the
 * server, so names never reach the browser.
 */

export interface Identity {
  login: string;
  name: string | null;
  avatarUrl: string;
  email?: string | null;
}

export interface MaskFlags {
  /** Name, login and avatar removed: someone else's row seen without team access. */
  anonymous?: boolean;
  /** The signed-in person's own row. */
  isViewer?: boolean;
}

export function maskRows<T extends Identity>(rows: T[], viewerLogin: string, reveal: boolean): (T & MaskFlags)[] {
  const me = viewerLogin.toLowerCase();
  return rows.map((row, i) => {
    const isViewer = row.login.toLowerCase() === me;
    if (reveal || isViewer) return { ...row, isViewer };
    return { ...row, login: `teammate-${i + 1}`, name: null, avatarUrl: "", email: null, anonymous: true, isViewer: false };
  });
}
