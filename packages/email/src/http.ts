/** Small HTTP helpers shared by the provider adapters. */

export function sanitize(text: string, secrets: Array<string | undefined>): string {
  let out = text;
  for (const secret of secrets) {
    if (secret && secret.length >= 8) {
      out = out.replaceAll(secret, "[REDACTED]");
    }
  }
  return out.replace(/\s+/g, " ").trim().slice(0, 300);
}

/**
 * A failure before the request reached the provider is a rejection and may be
 * failed over. A timeout or a reset after the request was written is ambiguous
 * and must not be failed over (ADR-0023 §2).
 */
export function classifyNetworkError(error: unknown): "rejected" | "ambiguous" {
  const code = (error as { cause?: { code?: unknown } }).cause?.code;
  if (typeof code === "string") {
    if (
      code === "ECONNREFUSED" ||
      code === "ENOTFOUND" ||
      code === "EAI_AGAIN" ||
      code === "EHOSTUNREACH" ||
      code === "ENETUNREACH"
    ) {
      return "rejected";
    }
  }
  return "ambiguous";
}

export function errorDetail(error: unknown, secrets: Array<string | undefined>): string {
  if (error instanceof Error) {
    const code = (error as { cause?: { code?: unknown } }).cause?.code;
    const suffix = typeof code === "string" ? ` ${code}` : "";
    return sanitize(`${error.name}: ${error.message}${suffix}`, secrets);
  }
  return sanitize(String(error), secrets);
}

export async function readDetail(response: Response): Promise<string> {
  return response.text().catch(() => "");
}
