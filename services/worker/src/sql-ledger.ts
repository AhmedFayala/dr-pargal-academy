import type postgres from "postgres";
import type { AttemptRecord, ProviderLedger, ProviderState } from "@dr-pargal/email";

/**
 * SQL ledger for the outbox worker (ADR-0023 §4). Attempts, daily quota, and
 * circuit state are written in one transaction so a crash cannot leave a send
 * counted without its attempt row or vice versa.
 */

type DailyRow = { used: number };
type HealthRow = { consecutive_failures: number; open_until: Date | null };

export class SqlProviderLedger implements ProviderLedger {
  constructor(private readonly sql: postgres.Sql) {}

  async load(provider: string, day: string): Promise<ProviderState> {
    const daily = await this.sql<DailyRow[]>`
      select used from email_provider_daily
       where provider = ${provider} and day = ${day}::date
    `;
    const health = await this.sql<HealthRow[]>`
      select consecutive_failures, open_until from email_provider_health
       where provider = ${provider}
    `;
    return {
      usedToday: daily[0]?.used ?? 0,
      consecutiveFailures: health[0]?.consecutive_failures ?? 0,
      openUntil: health[0]?.open_until ?? null,
    };
  }

  async record(attempt: AttemptRecord): Promise<void> {
    const detail = attempt.detail?.slice(0, 300) ?? null;
    const accepted = attempt.outcome === "accepted" ? 1 : 0;
    const rejected = attempt.outcome === "rejected" ? 1 : 0;
    const ambiguous = attempt.outcome === "ambiguous" ? 1 : 0;
    const used = attempt.usage ? 1 : 0;

    await this.sql.begin(async (tx) => {
      await tx`
        insert into email_delivery_attempts
          (outbox_id, outbox_attempt, provider, outcome, http_status, provider_message_id, detail)
        values (${attempt.messageId}, ${attempt.outboxAttempt ?? 1}, ${attempt.provider},
                ${attempt.outcome}, ${attempt.httpStatus ?? null}, ${attempt.providerMessageId ?? null},
                ${detail})
      `;

      await tx`
        insert into email_provider_daily (provider, day, accepted, rejected, ambiguous, used)
        values (${attempt.provider}, ${attempt.day}::date, ${accepted}, ${rejected}, ${ambiguous}, ${used})
        on conflict (provider, day) do update set
          accepted = email_provider_daily.accepted + excluded.accepted,
          rejected = email_provider_daily.rejected + excluded.rejected,
          ambiguous = email_provider_daily.ambiguous + excluded.ambiguous,
          used = email_provider_daily.used + excluded.used
      `;

      if (attempt.outcome === "accepted") {
        await tx`
          insert into email_provider_health
            (provider, consecutive_failures, open_until, last_error, last_success_at, updated_at)
          values (${attempt.provider}, 0, null, null, ${attempt.now}, now())
          on conflict (provider) do update set
            consecutive_failures = 0,
            open_until = null,
            last_error = null,
            last_success_at = ${attempt.now},
            updated_at = now()
        `;
        return;
      }

      if (attempt.outcome === "rejected") {
        await tx`
          insert into email_provider_health
            (provider, consecutive_failures, open_until, last_error, updated_at)
          values (${attempt.provider}, 1,
                  case when 1 >= ${attempt.failureThreshold}
                       then ${attempt.now}::timestamptz + make_interval(secs => ${attempt.cooldownSeconds})
                       else null end,
                  ${detail}, now())
          on conflict (provider) do update set
            consecutive_failures = email_provider_health.consecutive_failures + 1,
            open_until = case
              when email_provider_health.consecutive_failures + 1 >= ${attempt.failureThreshold}
              then now() + make_interval(secs => least(
                ${attempt.cooldownSeconds} * power(2, greatest(0, email_provider_health.consecutive_failures + 1 - ${attempt.failureThreshold})),
                3600
              ))
              else email_provider_health.open_until
            end,
            last_error = ${detail},
            updated_at = now()
        `;
        return;
      }

      if (attempt.outcome === "ambiguous") {
        await tx`
          insert into email_provider_health
            (provider, consecutive_failures, open_until, last_error, updated_at)
          values (${attempt.provider}, 1,
                  ${attempt.now}::timestamptz + make_interval(secs => ${attempt.cooldownSeconds}),
                  ${detail}, now())
          on conflict (provider) do update set
            consecutive_failures = email_provider_health.consecutive_failures + 1,
            open_until = now() + make_interval(secs => ${attempt.cooldownSeconds}),
            last_error = ${detail},
            updated_at = now()
        `;
      }
    });
  }
}
