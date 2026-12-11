import {
  DeliveryFailure,
  type AttemptOutcome,
  type AttemptRecord,
  type ChainProvider,
  type DeliveryAttemptSummary,
  type DeliverySuccess,
  type EmailMessage,
  type ProviderLedger,
  type ProviderSendResult,
} from "./types.js";

/**
 * Ordered provider chain (ADR-0023).
 *
 * Rejections fail over. Ambiguity never fails over: an idempotent provider is
 * retried once with the same key; a non-idempotent provider ends as an honest
 * failure. This is the no-duplicate invariant.
 */

export type ChainOptions = {
  providers: ChainProvider[];
  ledger: ProviderLedger;
  failureThreshold?: number;
  cooldownSeconds?: number;
  reservePercent?: number;
  idempotentRetryDelayMs?: number;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: Record<string, unknown>) => void;
};

export type ChainTransport = {
  name: "chain";
  send(message: EmailMessage): Promise<DeliverySuccess>;
};

export function softCap(dailyCap: number, reservePercent: number): number {
  const reserve = Math.min(90, Math.max(0, reservePercent));
  return Math.max(1, Math.floor((dailyCap * (100 - reserve)) / 100));
}

export function createChain(options: ChainOptions): ChainTransport {
  const now = options.now ?? (() => new Date());
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const failureThreshold = options.failureThreshold ?? 3;
  const cooldownSeconds = options.cooldownSeconds ?? 300;
  const reservePercent = options.reservePercent ?? 10;
  const retryDelayMs = options.idempotentRetryDelayMs ?? 1_000;

  return {
    name: "chain",
    async send(message: EmailMessage): Promise<DeliverySuccess> {
      const day = now().toISOString().slice(0, 10);
      const attempts: DeliveryAttemptSummary[] = [];

      const record = async (
        provider: string,
        outcome: AttemptOutcome,
        extra: { usage?: boolean; status?: number; messageId?: string; detail?: string } = {},
      ): Promise<void> => {
        const attempt: AttemptRecord = {
          messageId: message.id,
          ...(message.outboxAttempt !== undefined ? { outboxAttempt: message.outboxAttempt } : {}),
          provider,
          day,
          outcome,
          usage: extra.usage ?? false,
          ...(extra.status !== undefined ? { httpStatus: extra.status } : {}),
          ...(extra.messageId !== undefined ? { providerMessageId: extra.messageId } : {}),
          ...(extra.detail !== undefined ? { detail: extra.detail } : {}),
          now: now(),
          failureThreshold,
          cooldownSeconds,
        };
        await options.ledger.record(attempt);
        attempts.push({
          provider,
          outcome,
          ...(extra.status !== undefined ? { status: extra.status } : {}),
          ...(extra.detail !== undefined ? { detail: extra.detail } : {}),
        });
      };

      for (const entry of options.providers) {
        const name = entry.provider.name;
        const state = await options.ledger.load(name, day);
        const current = now();

        if (state.openUntil !== null && state.openUntil.getTime() > current.getTime()) {
          await record(name, "skipped_circuit", { detail: `open_until=${state.openUntil.toISOString()}` });
          continue;
        }

        if (entry.dailyCap !== undefined) {
          const cap = softCap(entry.dailyCap, reservePercent);
          if (state.usedToday >= cap) {
            await record(name, "skipped_cap", { detail: `used=${state.usedToday} soft_cap=${cap}` });
            continue;
          }
        }

        let result: ProviderSendResult;
        try {
          result = await entry.provider.send(message);
        } catch (error) {
          result = {
            outcome: "ambiguous",
            detail: error instanceof Error ? error.message.slice(0, 300) : "provider_threw",
          };
        }

        if (result.outcome === "accepted") {
          await record(name, "accepted", {
            usage: true,
            ...(result.messageId !== undefined ? { messageId: result.messageId } : {}),
          });
          options.log?.({ level: "info", msg: "email_delivered", provider: name, message_id: result.messageId ?? null });
          return {
            provider: name,
            ...(result.messageId !== undefined ? { messageId: result.messageId } : {}),
            attempts,
          };
        }

        if (result.outcome === "rejected") {
          await record(name, "rejected", {
            ...(result.status !== undefined ? { status: result.status } : {}),
            ...(result.detail !== undefined ? { detail: result.detail } : {}),
          });
          options.log?.({
            level: "warn",
            msg: "email_provider_rejected",
            provider: name,
            status: result.status ?? null,
          });
          continue;
        }

        await record(name, "ambiguous", {
          usage: true,
          ...(result.detail !== undefined ? { detail: result.detail } : {}),
        });
        options.log?.({
          level: "warn",
          msg: "email_provider_ambiguous",
          provider: name,
          idempotent: entry.provider.idempotent,
        });

        if (!entry.provider.idempotent) {
          throw new DeliveryFailure("ambiguous", `ambiguous_delivery provider=${name}`, attempts);
        }

        // Same provider, same idempotency key, one retry: a second acceptance is
        // still the same single delivery.
        await sleep(retryDelayMs);
        let retry: ProviderSendResult;
        try {
          retry = await entry.provider.send(message);
        } catch (error) {
          retry = {
            outcome: "ambiguous",
            detail: error instanceof Error ? error.message.slice(0, 300) : "provider_threw",
          };
        }

        if (retry.outcome === "accepted") {
          await record(name, "accepted", {
            ...(retry.messageId !== undefined ? { messageId: retry.messageId } : {}),
          });
          options.log?.({
            level: "info",
            msg: "email_delivered_after_idempotent_retry",
            provider: name,
            message_id: retry.messageId ?? null,
          });
          return {
            provider: name,
            ...(retry.messageId !== undefined ? { messageId: retry.messageId } : {}),
            attempts,
          };
        }

        if (retry.outcome === "rejected") {
          await record(name, "rejected", {
            ...(retry.status !== undefined ? { status: retry.status } : {}),
            ...(retry.detail !== undefined ? { detail: retry.detail } : {}),
          });
          throw new DeliveryFailure(
            "ambiguous",
            `ambiguous_delivery provider=${name} retry_rejected`,
            attempts,
          );
        }

        await record(name, "ambiguous", {
          ...(retry.detail !== undefined ? { detail: retry.detail } : {}),
        });
        throw new DeliveryFailure(
          "ambiguous",
          `ambiguous_delivery provider=${name} retry_ambiguous`,
          attempts,
        );
      }

      throw new DeliveryFailure("rejected", "all_providers_exhausted", attempts);
    },
  };
}
