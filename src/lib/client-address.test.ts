import { describe, expect, it } from "vitest";
import { clientAddress, isInternal } from "./client-address";

describe("clientAddress", () => {
  it("skips the host's private hops to reach the visitor (Render appends a 10.x address)", () => {
    expect(clientAddress("41.174.12.9, 10.196.14.228")).toBe("41.174.12.9");
    expect(clientAddress("41.174.12.9, 172.20.0.3, 10.0.0.1")).toBe("41.174.12.9");
  });

  it("takes the right-most public hop, so a client can't pick its own address", () => {
    // The visitor typed "8.8.8.8" into the header; the proxy appended what it really saw.
    expect(clientAddress("8.8.8.8, 41.174.12.9, 10.196.14.228")).toBe("41.174.12.9");
  });

  it("handles a single hop, ports, IPv6 and IPv4-mapped addresses", () => {
    expect(clientAddress("41.174.12.9")).toBe("41.174.12.9");
    expect(clientAddress("41.174.12.9:51234")).toBe("41.174.12.9");
    expect(clientAddress("[2001:db8:85a3::8a2e:370:7334]:443")).toBe("2001:db8:85a3::8a2e:370:7334");
    expect(clientAddress("::ffff:41.174.12.9")).toBe("41.174.12.9");
  });

  it("falls back to X-Real-IP, then to whatever there is", () => {
    expect(clientAddress(null, "41.174.12.9")).toBe("41.174.12.9");
    expect(clientAddress("10.0.0.5", "41.174.12.9")).toBe("41.174.12.9");
    expect(clientAddress("10.0.0.5")).toBe("10.0.0.5");
    expect(clientAddress(null)).toBe("unknown");
  });
});

describe("isInternal", () => {
  it("knows the private and reserved ranges", () => {
    for (const ip of [
      "10.1.2.3",
      "127.0.0.1",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.1.1",
      "100.64.0.1",
      "::1",
      "fd12:3456::1",
      "fe80::1",
      "unknown",
    ]) {
      expect(isInternal(ip), ip).toBe(true);
    }
    for (const ip of ["41.174.12.9", "172.32.0.1", "8.8.8.8", "2001:4860:4860::8888"]) {
      expect(isInternal(ip), ip).toBe(false);
    }
  });
});
