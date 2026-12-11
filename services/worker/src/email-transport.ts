import {
  createChain,
  DeliveryFailure,
  emailConfigFromEnv,
  type ProviderLedger,
} from "@dr-pargal/email";
import { renderEmail, type EmailParams } from "@dr-pargal/i18n";
import type { OutboxMessage, Transport } from "./outbox.js";

/**
 * Worker adapter from the sealed outbox to the ordered provider chain
 * (ADR-0023). Rendering stays here; the chain sees only the rendered message and
 * the outbox identity.
 */

export type ChainTransportOptions = {
  env: NodeJS.ProcessEnv;
  ledger: ProviderLedger;
  log?: (line: Record<string, unknown>) => void;
  fetchImpl?: typeof fetch;
};

function positiveInteger(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function chainTransportFromEnv(options: ChainTransportOptions): Transport {
  const config = emailConfigFromEnv(options.env, options.fetchImpl);
  if (config.providers.length === 0) {
    throw new Error(`email_transport_misconfigured missing=${config.missing.join(",")}`);
  }

  const chain = createChain({
    providers: config.providers,
    ledger: options.ledger,
    failureThreshold: positiveInteger(options.env.DPA_EMAIL_FAILURE_THRESHOLD, 3),
    cooldownSeconds: positiveInteger(options.env.DPA_EMAIL_CIRCUIT_COOLDOWN_SECONDS, 300),
    reservePercent: positiveInteger(options.env.DPA_EMAIL_CAP_RESERVE_PERCENT, 10),
    idempotentRetryDelayMs: positiveInteger(options.env.DPA_EMAIL_IDEMPOTENT_RETRY_DELAY_MS, 1_000),
    ...(options.log ? { log: options.log } : {}),
  });

  return {
    name: "chain",
    async send(message: OutboxMessage): Promise<void> {
      const content = renderEmail(message.template, (message.params ?? {}) as EmailParams);
      await chain.send({
        id: message.id,
        to: message.to,
        subject: content.subject,
        text: content.text,
        outboxAttempt: message.attempts,
      });
    },
  };
}

export { DeliveryFailure };
