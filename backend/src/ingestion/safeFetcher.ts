import dns from "node:dns/promises";
import https from "node:https";
import net from "node:net";
import { AppError } from "../middleware/errorHandler";
import { ALLOWED_INGESTION_HOSTS } from "./sourceManifest";

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

export interface PinnedTransportResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
}

export type PinnedHttpsTransport = (params: {
  url: URL;
  pinnedAddress: ResolvedAddress;
  pinnedAddresses: readonly ResolvedAddress[];
  timeoutMs: number;
  maxBytes: number;
  headers: Record<string, string>;
}) => Promise<PinnedTransportResponse>;

export interface FetchDocumentOptions {
  allowedHosts?: readonly string[];
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  maxRetries?: number;
  lookupFn?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  transportFn?: PinnedHttpsTransport;
}

export interface FetchedDocumentPayload {
  finalUrl: string;
  pinnedIp: string;
  contentType: string;
  buffer: Buffer;
}

const ALLOWED_CONTENT_TYPES = [
  "text/html",
  "application/xhtml+xml",
  "application/pdf",
  "text/plain",
];

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map((part) => Number(part));
  return (
    (((parts[0] ?? 0) << 24) |
      ((parts[1] ?? 0) << 16) |
      ((parts[2] ?? 0) << 8) |
      (parts[3] ?? 0)) >>>
    0
  );
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const val = ipv4ToInt(ip);
  const inRange = (start: string, end: string) => val >= ipv4ToInt(start) && val <= ipv4ToInt(end);
  return (
    inRange("0.0.0.0", "0.255.255.255") ||
    inRange("10.0.0.0", "10.255.255.255") ||
    inRange("100.64.0.0", "100.127.255.255") ||
    inRange("127.0.0.0", "127.255.255.255") ||
    inRange("169.254.0.0", "169.254.255.255") ||
    inRange("172.16.0.0", "172.31.255.255") ||
    inRange("192.0.0.0", "192.0.0.255") ||
    inRange("192.0.2.0", "192.0.2.255") ||
    inRange("192.168.0.0", "192.168.255.255") ||
    inRange("198.18.0.0", "198.19.255.255") ||
    inRange("198.51.100.0", "198.51.100.255") ||
    inRange("203.0.113.0", "203.0.113.255") ||
    inRange("224.0.0.0", "255.255.255.255")
  );
}

function parseIpv6Hextets(rawIp: string): number[] | null {
  const noZone = rawIp.split("%")[0]?.trim().toLowerCase() ?? "";
  if (!noZone) return null;

  // Handle trailing dotted IPv4 segment inside IPv6 (e.g. ::ffff:127.0.0.1)
  let normalized = noZone;
  const lastColon = noZone.lastIndexOf(":");
  const tail = lastColon >= 0 ? noZone.slice(lastColon + 1) : "";
  if (tail.includes(".")) {
    if (!net.isIPv4(tail)) return null;
    const v4Int = ipv4ToInt(tail);
    const high = ((v4Int >>> 16) & 0xffff).toString(16);
    const low = (v4Int & 0xffff).toString(16);
    normalized = `${noZone.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const halves = normalized.split("::");
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(":").filter(Boolean) : [];
  const right = halves[1] ? halves[1].split(":").filter(Boolean) : [];
  const totalPresent = left.length + right.length;

  if (halves.length === 1 && totalPresent !== 8) return null;
  if (halves.length === 2 && totalPresent >= 8) return null;

  const missingZeros = halves.length === 2 ? 8 - totalPresent : 0;
  const fullParts = [...left, ...Array.from({ length: missingZeros }, () => "0"), ...right];
  if (fullParts.length !== 8) return null;

  const hextets: number[] = [];
  for (const part of fullParts) {
    if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
    hextets.push(Number.parseInt(part, 16));
  }
  return hextets;
}

function hextetsToIpv4(high: number, low: number): string {
  return `${(high >>> 8) & 0xff}.${high & 0xff}.${(low >>> 8) & 0xff}.${low & 0xff}`;
}

export function isPrivateOrReservedIp(ipAddress: string): boolean {
  const withoutZone = ipAddress.split("%")[0]?.trim().toLowerCase() ?? "";
  if (!withoutZone) return true;

  if (net.isIPv4(withoutZone)) {
    return isPrivateOrReservedIpv4(withoutZone);
  }

  if (net.isIPv6(withoutZone)) {
    const h = parseIpv6Hextets(withoutZone);
    if (!h) return true;

    const allZeroPrefix = h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0;
    // Unspecified (::) and Loopback (::1)
    if (allZeroPrefix && h[5] === 0 && h[6] === 0 && (h[7] === 0 || h[7] === 1)) {
      return true;
    }
    // IPv4-compatible IPv6 (::x.x.x.x)
    if (allZeroPrefix && h[5] === 0 && (h[6] !== 0 || (h[7] ?? 0) > 1)) {
      return isPrivateOrReservedIpv4(hextetsToIpv4(h[6]!, h[7]!));
    }
    // IPv4-mapped IPv6 (::ffff:x.x.x.x or ::ffff:7f00:1)
    if (allZeroPrefix && h[5] === 0xffff) {
      return isPrivateOrReservedIpv4(hextetsToIpv4(h[6]!, h[7]!));
    }
    // IPv4-translated (::ffff:0:x.x.x.x)
    if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0xffff && h[5] === 0) {
      return isPrivateOrReservedIpv4(hextetsToIpv4(h[6]!, h[7]!));
    }
    // NAT64 well-known (64:ff9b::/96) and local-use (64:ff9b:1::/48)
    if (h[0] === 0x0064 && h[1] === 0xff9b && ((h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) || h[2] === 1)) {
      return isPrivateOrReservedIpv4(hextetsToIpv4(h[6]!, h[7]!));
    }
    // Discard-only prefix 100::/64
    if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) {
      return true;
    }
    // 6to4 (2002::/16) embedding private/reserved IPv4
    if (h[0] === 0x2002) {
      return isPrivateOrReservedIpv4(hextetsToIpv4(h[1]!, h[2]!));
    }
    // Teredo (2001::/32) & benchmarking / documentation (2001:db8::/32, 2001:2::/48)
    if (
      h[0] === 0x2001 &&
      (h[1] === 0 || h[1] === 0x0db8 || (h[1] === 0x0002 && h[2] === 0))
    ) {
      return true;
    }
    // Unique local IPv6 unicast (fc00::/7)
    if ((h[0]! & 0xfe00) === 0xfc00) {
      return true;
    }
    // Link-local unicast (fe80::/10)
    if ((h[0]! & 0xffc0) === 0xfe80) {
      return true;
    }
    // Multicast (ff00::/8)
    if ((h[0]! & 0xff00) === 0xff00) {
      return true;
    }

    return false;
  }

  return true;
}

export async function validateAndResolveSafeTarget(
  rawUrl: string,
  allowedHosts: readonly string[],
  lookupFn: (hostname: string) => Promise<Array<{ address: string; family: number }>>,
): Promise<{ url: URL; pinnedAddress: ResolvedAddress; pinnedAddresses: ResolvedAddress[] }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppError(`Invalid ingestion URL: ${rawUrl}`, 400, "INGEST_INVALID_URL");
  }

  if (parsed.protocol !== "https:") {
    throw new AppError(
      `Only HTTPS URLs are allowed for ingestion (${parsed.protocol})`,
      400,
      "INGEST_PROTOCOL_FORBIDDEN",
    );
  }

  if (parsed.username || parsed.password) {
    throw new AppError("Embedded credentials in URLs are forbidden", 400, "INGEST_URL_FORBIDDEN");
  }

  const host = parsed.hostname.toLowerCase();
  const normalizedAllowlist = new Set(allowedHosts.map((h) => h.toLowerCase()));
  if (!normalizedAllowlist.has(host)) {
    throw new AppError(
      `Host ${host} is not on the curated ingestion allowlist`,
      403,
      "INGEST_HOST_NOT_ALLOWED",
    );
  }

  if (net.isIP(host) !== 0) {
    throw new AppError("Direct IP literal URLs are forbidden", 403, "INGEST_SSRF_BLOCKED");
  }

  const resolvedAddresses = await lookupFn(host);
  if (!resolvedAddresses || resolvedAddresses.length === 0) {
    throw new AppError(
      `DNS resolution returned no addresses for ${host}`,
      502,
      "INGEST_DNS_FAILED",
    );
  }

  // Every resolved address must be globally routable; prefer IPv4 ahead of IPv6 for Happy Eyeballs
  const validatedList: ResolvedAddress[] = [];
  for (const record of resolvedAddresses) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new AppError(
        `SSRF protection blocked private or reserved IP resolution for ${host}`,
        403,
        "INGEST_SSRF_BLOCKED",
      );
    }
    if (record.family === 4 || record.family === 6) {
      validatedList.push({ address: record.address, family: record.family });
    }
  }

  validatedList.sort((a, b) => a.family - b.family);
  const pinned = validatedList[0];
  if (!pinned) {
    throw new AppError(
      `DNS resolution returned no valid IPv4/IPv6 family for ${host}`,
      502,
      "INGEST_DNS_FAILED",
    );
  }

  return { url: parsed, pinnedAddress: pinned, pinnedAddresses: validatedList };
}

/**
 * Executes an HTTPS GET pinned directly to the already-validated IP address(es)
 * without issuing a second DNS lookup (preventing DNS rebinding), while preserving
 * TLS SNI & hostname certificate verification.
 */
export const defaultPinnedHttpsTransport: PinnedHttpsTransport = ({
  url,
  pinnedAddress,
  pinnedAddresses,
  timeoutMs,
  maxBytes,
  headers,
}) => {
  return new Promise<PinnedTransportResponse>((resolve, reject) => {
    let settled = false;
    const finishErr = (err: unknown) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };

    const port = url.port ? Number(url.port) : 443;
    const req = https.request(
      {
        protocol: "https:",
        hostname: url.hostname,
        servername: url.hostname,
        port,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: {
          ...headers,
          Host: url.host,
        },
        lookup: (_hostname, options, callback) => {
          const wantsAll =
            typeof options === "object" && options !== null && "all" in options && options.all;
          if (wantsAll) {
            callback(
              null,
              pinnedAddresses.map((entry) => ({ address: entry.address, family: entry.family })),
            );
          } else {
            callback(null, pinnedAddress.address, pinnedAddress.family);
          }
        },
      },
      (res) => {
        const declaredLengthHeader = res.headers["content-length"];
        const declaredRaw = Array.isArray(declaredLengthHeader)
          ? declaredLengthHeader[0]
          : declaredLengthHeader;
        if (declaredRaw) {
          const declaredLength = Number(declaredRaw);
          if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
            res.destroy();
            req.destroy();
            finishErr(
              new AppError(
                `Response size (${declaredLength} bytes) exceeds maxBytes (${maxBytes})`,
                413,
                "INGEST_PAYLOAD_TOO_LARGE",
              ),
            );
            return;
          }
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;

        res.on("data", (chunk: Buffer) => {
          totalBytes += chunk.byteLength;
          if (totalBytes > maxBytes) {
            res.destroy();
            req.destroy();
            finishErr(
              new AppError(
                `Response stream exceeded maxBytes (${maxBytes})`,
                413,
                "INGEST_PAYLOAD_TOO_LARGE",
              ),
            );
            return;
          }
          chunks.push(chunk);
        });

        res.on("end", () => {
          if (!settled) {
            settled = true;
            resolve({
              status: res.statusCode ?? 0,
              headers: res.headers,
              body: Buffer.concat(chunks),
            });
          }
        });

        res.on("error", finishErr);
      },
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new AppError("The operation was aborted due to timeout", 504, "INGEST_TIMEOUT"));
    });
    req.on("error", finishErr);
    req.end();
  });
};

async function fetchOfficialDocumentOnce(
  targetUrl: string,
  options: FetchDocumentOptions = {},
): Promise<FetchedDocumentPayload> {
  const allowedHosts = options.allowedHosts ?? ALLOWED_INGESTION_HOSTS;
  const maxBytes = options.maxBytes ?? 10_485_760;
  const timeoutMs = options.timeoutMs ?? 20_000;
  const maxRedirects = options.maxRedirects ?? 3;
  const lookupFn =
    options.lookupFn ?? ((hostname: string) => dns.lookup(hostname, { all: true }));
  const transportFn = options.transportFn ?? defaultPinnedHttpsTransport;

  let currentUrl = targetUrl;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const { url: validatedUrl, pinnedAddress, pinnedAddresses } = await validateAndResolveSafeTarget(
      currentUrl,
      allowedHosts,
      lookupFn,
    );

    const response = await transportFn({
      url: validatedUrl,
      pinnedAddress,
      pinnedAddresses,
      timeoutMs,
      maxBytes,
      headers: {
        "User-Agent": "SatarkAI-Knowledge-Ingestor/1.0 (+official-awareness-indexing)",
        Accept: "text/html,application/pdf,application/xhtml+xml;q=0.9",
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const rawLocation = response.headers.location;
      const location = Array.isArray(rawLocation) ? rawLocation[0] : rawLocation;
      if (!location) {
        throw new AppError(
          `Redirect (${response.status}) missing Location header`,
          502,
          "INGEST_REDIRECT_ERROR",
        );
      }
      currentUrl = new URL(location, validatedUrl).toString();
      continue;
    }

    if (response.status < 200 || response.status >= 300) {
      throw new AppError(
        `Upstream source returned HTTP ${response.status} for ${validatedUrl.hostname}`,
        502,
        "INGEST_HTTP_ERROR",
      );
    }

    const rawCt = response.headers["content-type"];
    const contentType = ((Array.isArray(rawCt) ? rawCt[0] : rawCt) ?? "").toLowerCase();
    const mimeOnly = contentType.split(";")[0]?.trim() || "";
    if (!ALLOWED_CONTENT_TYPES.includes(mimeOnly)) {
      throw new AppError(
        `Unsupported MIME type '${mimeOnly || "unknown"}' from ${validatedUrl.hostname}`,
        415,
        "INGEST_UNSUPPORTED_MEDIA",
      );
    }

    return {
      finalUrl: validatedUrl.toString(),
      pinnedIp: pinnedAddress.address,
      contentType,
      buffer: response.body,
    };
  }

  throw new AppError("Exceeded maximum redirect hops during ingestion", 502, "INGEST_REDIRECT_LIMIT");
}

/**
 * Fetches curated official advisory URLs securely with allowlist enforcement,
 * DNS-based private/reserved IPv4+IPv6 checks, pinned-IP TLS connections (anti-DNS-rebinding),
 * manual redirect re-validation, strict byte caps, and bounded transient retries.
 */
export async function fetchOfficialDocument(
  targetUrl: string,
  options: FetchDocumentOptions = {},
): Promise<FetchedDocumentPayload> {
  const maxRetries = options.maxRetries ?? 1;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await fetchOfficialDocumentOnce(targetUrl, options);
    } catch (err) {
      lastError = err;
      // Never retry SSRF/allowlist/protocol/size/MIME rejections
      if (err instanceof AppError && err.statusCode >= 400 && err.statusCode < 500) {
        throw err;
      }
      if (attempt >= maxRetries) {
        throw err;
      }
    }
  }

  throw lastError;
}
