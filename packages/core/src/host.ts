export class NonLoopbackBindError extends Error {
  constructor(host: string) {
    super(
      `refusing to bind ${host}: Phase 1 services must bind a loopback address (127.0.0.1, ::1, localhost)`,
    );
    this.name = "NonLoopbackBindError";
  }
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "::1", "localhost"]);

/** Phase 1 has no public listener; any non-loopback bind is a refusal, not a warning. */
export function assertLoopbackHost(host: string): void {
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new NonLoopbackBindError(host);
  }
}
