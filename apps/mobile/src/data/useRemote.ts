import { useEffect, useState } from "react";
import { ApiError } from "../api/client";
import { SessionError } from "../session/session";

export type RemoteState<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "offline" }
  | { status: "error"; error: unknown };

/**
 * Minimal remote-read hook: loading → ready/offline/error, with a reload
 * trigger. Session expiry/reconnect is routed to the shell callbacks; network
 * failures show the offline state instead of a generic error.
 */
export function useRemote<T>(
  loader: (() => Promise<T>) | null,
  deps: ReadonlyArray<unknown>,
  callbacks?: { onExpired?: () => void; onReconnect?: () => void },
): [RemoteState<T>, () => void] {
  const [state, setState] = useState<RemoteState<T>>({ status: "loading" });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let cancelled = false;
    if (loader === null) {
      setState({ status: "loading" });
      return;
    }
    setState({ status: "loading" });
    loader()
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof SessionError && error.code === "SESSION_EXPIRED") {
          callbacks?.onExpired?.();
          setState({ status: "error", error });
          return;
        }
        if (error instanceof SessionError && error.code === "SESSION_RECONNECT") {
          callbacks?.onReconnect?.();
          setState({ status: "offline" });
          return;
        }
        if (error instanceof ApiError && (error.code === "NETWORK" || error.code === "TIMEOUT")) {
          setState({ status: "offline" });
          return;
        }
        setState({ status: "error", error });
      });
    return () => {
      cancelled = true;
    };
  }, [...deps, nonce]);
  return [state, () => setNonce((value) => value + 1)];
}
