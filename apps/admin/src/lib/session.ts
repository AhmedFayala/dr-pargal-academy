/**
 * Session bounds of the dashboard (ADR-0024 §4, D1 §12.3).
 *
 * The server is authoritative: it refuses a request past the idle bound or the
 * absolute cap. This clock is the fast path — it locks the UI at 15 minutes without
 * pointer or key activity, and at 8 hours from sign-in regardless of activity, so a
 * forgotten tab does not keep an access token in memory.
 */
export const IDLE_LIMIT_MS = 15 * 60 * 1000;
export const ABSOLUTE_LIMIT_MS = 8 * 60 * 60 * 1000;
/** The top bar countdown appears for the last five minutes of the bound. */
export const WARNING_WINDOW_MS = 5 * 60 * 1000;

const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "touchstart"] as const;
/** A pointer move is throttled: activity is a boolean, not a stream. */
const MOVE_THROTTLE_MS = 5_000;
const TICK_MS = 1_000;

export type LockReason = "idle" | "absolute";

export type SessionClockHandlers = {
  /** Remaining milliseconds, or 0 while the session is outside the warning window. */
  onTick(remainingMs: number): void;
  onLock(reason: LockReason): void;
};

export class SessionClock {
  private readonly handlers: SessionClockHandlers;
  private readonly now: () => number;
  private signedInAt = 0;
  private lastActivityAt = 0;
  private lastMoveAt = 0;
  private interval: number | null = null;
  private running = false;
  private readonly onActivity = (): void => this.touch();

  constructor(handlers: SessionClockHandlers, now: () => number = () => Date.now()) {
    this.handlers = handlers;
    this.now = now;
  }

  start(signedInAt: number): void {
    this.signedInAt = signedInAt;
    this.lastActivityAt = signedInAt;
    this.lastMoveAt = 0;
    if (this.running) return;
    this.running = true;
    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, this.onActivity, { passive: true });
    }
    this.interval = window.setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    for (const event of ACTIVITY_EVENTS) {
      window.removeEventListener(event, this.onActivity);
    }
    if (this.interval !== null) window.clearInterval(this.interval);
    this.interval = null;
  }

  /** A pointer or key event; the published activity time moves at most every 5 s. */
  touch(): void {
    if (!this.running) return;
    const now = this.now();
    if (now - this.lastMoveAt < MOVE_THROTTLE_MS) return;
    this.lastMoveAt = now;
    this.lastActivityAt = now;
  }

  /** Milliseconds until the earlier of the idle deadline and the absolute cap. */
  remainingMs(): number {
    if (!this.running) return 0;
    const idleDeadline = this.lastActivityAt + IDLE_LIMIT_MS;
    const absoluteDeadline = this.signedInAt + ABSOLUTE_LIMIT_MS;
    return Math.min(idleDeadline, absoluteDeadline) - this.now();
  }

  private tick(): void {
    const remaining = this.remainingMs();
    if (remaining <= 0) {
      const reason: LockReason =
        this.signedInAt + ABSOLUTE_LIMIT_MS <= this.lastActivityAt + IDLE_LIMIT_MS
          ? "absolute"
          : "idle";
      this.stop();
      this.handlers.onLock(reason);
      return;
    }
    this.handlers.onTick(remaining <= WARNING_WINDOW_MS ? remaining : 0);
  }
}
