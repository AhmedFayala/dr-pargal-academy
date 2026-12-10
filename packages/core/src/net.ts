/**
 * IPv4 CIDR matching for the trusted-proxy decision. The server accepts only IPv4
 * CIDRs in configuration; an IPv4-mapped IPv6 socket address is folded back to its
 * IPv4 form before comparison.
 */

function ipv4ToInt(address: string): number | null {
  const parts = address.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = (value * 256 + octet) >>> 0;
  }
  return value;
}

function normalizeAddress(address: string): string {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address);
  return mapped ? mapped[1]! : address;
}

/** True when the dotted-quad address falls inside the IPv4 CIDR. */
export function isIpv4InCidr(address: string, cidr: string): boolean {
  const [network, prefixRaw] = cidr.split("/");
  const prefix = Number(prefixRaw);
  if (!network || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
  const addressValue = ipv4ToInt(normalizeAddress(address));
  const networkValue = ipv4ToInt(network);
  if (addressValue === null || networkValue === null) return false;
  if (prefix === 0) return true;
  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  return (addressValue & mask) === (networkValue & mask);
}

/** True when the socket address belongs to a configured trusted proxy network. */
export function isTrustedProxy(address: string | null, cidrs: readonly string[]): boolean {
  if (!address || cidrs.length === 0) return false;
  return cidrs.some((cidr) => isIpv4InCidr(address, cidr));
}
