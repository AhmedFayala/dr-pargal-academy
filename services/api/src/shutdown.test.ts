import { afterEach, describe, expect, test, vi } from "vitest";

type ShutdownModule = typeof import("./shutdown.js");

async function loadShutdown(): Promise<ShutdownModule | null> {
  try {
    return await import("./shutdown.js");
  } catch {
    return null;
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe("createShutdownHandler", () => {
  test("exits 0 when the server closes in time", async () => {
    const mod = await loadShutdown();
    expect(mod).not.toBeNull();
    vi.useFakeTimers();

    const exit = vi.fn();
    const server = { close: (cb: (err?: Error) => void) => cb() };
    const handler = mod!.createShutdownHandler(server, {
      timeoutMs: 10_000,
      exit,
      log: vi.fn(),
    });

    handler("SIGTERM");

    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  test("forces a non-zero exit after 10 seconds when close hangs", async () => {
    const mod = await loadShutdown();
    expect(mod).not.toBeNull();
    vi.useFakeTimers();

    const exit = vi.fn();
    const server = { close: () => undefined };
    const handler = mod!.createShutdownHandler(server, {
      timeoutMs: 10_000,
      exit,
      log: vi.fn(),
    });

    handler("SIGTERM");
    expect(exit).not.toHaveBeenCalled();

    vi.advanceTimersByTime(9_999);
    expect(exit).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
  });

  test("exits non-zero when close reports an error", async () => {
    const mod = await loadShutdown();
    expect(mod).not.toBeNull();
    vi.useFakeTimers();

    const exit = vi.fn();
    const server = {
      close: (cb: (err?: Error) => void) => cb(new Error("close failed")),
    };
    const handler = mod!.createShutdownHandler(server, {
      timeoutMs: 10_000,
      exit,
      log: vi.fn(),
    });

    handler("SIGTERM");

    expect(exit).toHaveBeenCalledWith(1);
  });

  test("ignores a second signal while shutdown is in progress", async () => {
    const mod = await loadShutdown();
    expect(mod).not.toBeNull();
    vi.useFakeTimers();

    const exit = vi.fn();
    const server = { close: () => undefined };
    const handler = mod!.createShutdownHandler(server, {
      timeoutMs: 10_000,
      exit,
      log: vi.fn(),
    });

    handler("SIGTERM");
    handler("SIGINT");

    vi.advanceTimersByTime(10_000);
    expect(exit).toHaveBeenCalledTimes(1);
  });
});
