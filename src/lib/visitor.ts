import "server-only";
import { headers } from "next/headers";
import { clientAddress } from "./client-address";

/** Who is asking, for rate limiting and the live globe's city lookup. See clientAddress. */
export async function visitorId(): Promise<string> {
  const h = await headers();
  return clientAddress(h.get("x-forwarded-for"), h.get("x-real-ip"));
}
