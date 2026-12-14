/**
 * The visitor's address from X-Forwarded-For. Each proxy appends the address it received
 * the request from, so the chain reads client, proxy, proxy… and only the right-hand end is
 * trustworthy: anything further left could have been typed by the client.
 *
 * Hosts add their own hops. Render's internal load balancer appends a private 10.x address,
 * so the last entry is Render, not the visitor. Walking from the right and skipping private
 * and reserved addresses lands on the first public hop, which is the visitor, and a client
 * still can't choose it: whatever they prepend sits to the left of it.
 */
export function clientAddress(forwardedFor: string | null, realIp: string | null = null): string {
  const hops = (forwardedFor ?? "").split(",").map(cleanHop).filter(Boolean);
  for (let i = hops.length - 1; i >= 0; i--) {
    if (!isInternal(hops[i])) return hops[i];
  }
  const real = cleanHop(realIp ?? "");
  if (real && !isInternal(real)) return real;
  return hops.at(-1) ?? (real || "unknown");
}

/** "1.2.3.4:5678" → "1.2.3.4", "[2001:db8::1]:443" → "2001:db8::1", "::ffff:1.2.3.4" → "1.2.3.4". */
function cleanHop(raw: string): string {
  let hop = raw.trim();
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(hop);
  if (bracketed) hop = bracketed[1];
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(hop)) hop = hop.replace(/:\d+$/, "");
  return hop.replace(/^::ffff:(?=\d{1,3}(\.\d{1,3}){3}$)/i, "").toLowerCase();
}

/** Private, loopback, link-local, carrier-grade NAT and other non-routable addresses. */
export function isInternal(ip: string): boolean {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  if (!ip.includes(":")) return true; // not an address at all ("unknown", a hostname)
  return ip === "::1" || ip === "::" || /^f[cd][0-9a-f]{2}:/.test(ip) || /^fe[89ab][0-9a-f]:/.test(ip);
}
