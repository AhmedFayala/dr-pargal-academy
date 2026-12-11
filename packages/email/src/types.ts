/** Shared email-delivery types and the provider chain contract (ADR-0023). */

export type EmailMessage = {
  /** Outbox row id (UUID). Also the provider idempotency identity. */
  id: string;
  to: string;
  subject: string;
  text: string;
  /** The outbox row attempt number, for the attempt ledger. */
  outboxAttempt?: number;
};

export type ProviderSendResult =
  | { outcome: "accepted"; messageId?: string }
  | { outcome: "rejected"; status?: number; detail?: string }
  | { outcome: "ambiguous"; detail: string };

export type EmailProvider = {
  name: string;
  /** True only when the provider enforces an idempotency key (ADR-0023 §2). */
  idempotent: boolean;
  send(message: EmailMessage): Promise<ProviderSendResult>;
};

export type ProviderState = {
  /** Accepted + ambiguous messages counted against today's cap. */
  usedToday: number;
  consecutiveFailures: number;
  openUntil: Date | null;
};

export type AttemptOutcome =
  | "accepted"
  | "rejected"
  | "ambiguous"
  | "skipped_circuit"
  | "skipped_cap";

export type AttemptRecord = {
  messageId: string;
  outboxAttempt?: number;
  provider: string;
  /** UTC day, YYYY-MM-DD. */
  day: string;
  outcome: AttemptOutcome;
  /** True only when this outcome consumes provider quota. */
  usage: boolean;
  httpStatus?: number;
  providerMessageId?: string;
  detail?: string;
  now: Date;
  failureThreshold: number;
  cooldownSeconds: number;
};

export interface ProviderLedger {
  load(provider: string, day: string): Promise<ProviderState>;
  record(attempt: AttemptRecord): Promise<void>;
}

export type ChainProvider = {
  provider: EmailProvider;
  /** Provider plan cap per UTC day. Omit for an uncapped provider. */
  dailyCap?: number;
};

export type DeliveryAttemptSummary = {
  provider: string;
  outcome: AttemptOutcome;
  status?: number;
  detail?: string;
};

export type DeliverySuccess = {
  provider: string;
  messageId?: string;
  attempts: DeliveryAttemptSummary[];
};

export class DeliveryFailure extends Error {
  readonly kind: "rejected" | "ambiguous";
  readonly attempts: DeliveryAttemptSummary[];

  constructor(kind: "rejected" | "ambiguous", message: string, attempts: DeliveryAttemptSummary[]) {
    super(message);
    this.name = "DeliveryFailure";
    this.kind = kind;
    this.attempts = attempts;
  }
}
