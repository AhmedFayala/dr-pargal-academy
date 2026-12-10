export type ClosableServer = {
  close(callback: (err?: Error) => void): void;
};

export type ShutdownOptions = {
  timeoutMs?: number;
  exit?: (code: number) => void;
  log?: (event: Record<string, unknown>) => void;
};

const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Graceful shutdown with a hard bound: if the server does not close within the
 * timeout, exit non-zero so systemd records a failed stop rather than hanging.
 */
export function createShutdownHandler(
  server: ClosableServer,
  options: ShutdownOptions = {},
): (signal: string) => void {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const exit = options.exit ?? ((code: number): void => process.exit(code));
  const log =
    options.log ??
    ((event: Record<string, unknown>): void => {
      console.log(JSON.stringify(event));
    });

  let shuttingDown = false;

  return (signal: string): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    log({ level: "info", msg: "shutting down", signal });

    const timer = setTimeout(() => {
      log({ level: "error", msg: "shutdown timeout", signal, timeoutMs });
      exit(1);
    }, timeoutMs);
    (timer as unknown as { unref?: () => void }).unref?.();

    server.close((error?: Error) => {
      clearTimeout(timer);
      if (error) {
        log({ level: "error", msg: "server close failed", name: error.name });
        exit(1);
        return;
      }
      exit(0);
    });
  };
}
