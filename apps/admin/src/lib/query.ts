import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "./api";
import { useToast } from "../providers/ToastProvider";

/**
 * The two data hooks the sections are built from. They are small on purpose: the
 * API owns pagination (opaque cursors, `limit` ≤ 100) and the client owns CSRF,
 * idempotency and step-up, so a section only has to say what to read and what to
 * write. Nothing here caches a full table: a list is one page at a time.
 */

/** Anything thrown becomes an `ApiError`; a refusal is never a crash. */
export function toApiError(cause: unknown): ApiError {
  if (cause instanceof ApiError) return cause;
  return new ApiError(0, "INTERNAL_ERROR");
}

export type QueryState<T> = {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  reload(): void;
};

/**
 * One read. `key` is the string form of everything the read depends on (filters,
 * page cursor, an id); when it changes the request is repeated and the previous one
 * is aborted, so a slow answer can never land on the wrong key.
 */
export function useApiQuery<T>(
  key: string,
  run: (signal: AbortSignal) => Promise<T>,
): QueryState<T> {
  const runRef = useRef(run);
  runRef.current = run;
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{ data: T | null; error: ApiError | null; loading: boolean }>(
    { data: null, error: null, loading: true },
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setState((previous) => ({ data: previous.data, error: null, loading: true }));
    runRef.current(controller.signal).then(
      (data) => {
        if (active) setState({ data, error: null, loading: false });
      },
      (cause: unknown) => {
        if (!active || controller.signal.aborted) return;
        setState({ data: null, error: toApiError(cause), loading: false });
      },
    );
    return () => {
      active = false;
      controller.abort();
    };
  }, [key, nonce]);

  const reload = useCallback((): void => setNonce((current) => current + 1), []);

  return { data: state.data, error: state.error, loading: state.loading, reload };
}

/** The shape every paginated section response has, whatever else it carries. */
export type PageOf<T> = { items: T[]; nextCursor: string | null };

export type PagedQueryState<T, P extends PageOf<T> = PageOf<T>> = {
  items: T[];
  nextCursor: string | null;
  /** The whole page: the courses list also carries its publish queue. */
  payload: P | null;
  loading: boolean;
  error: ApiError | null;
  /** Page 1 is 1; the stack of cursors is what "previous" walks back through. */
  page: number;
  hasNext: boolean;
  next(): void;
  previous(): void;
  /** Re-reads from the first page: what a mutation that changes the list needs. */
  reload(): void;
};

/**
 * A cursor-paginated list. The API hands back an opaque `nextCursor` and no total,
 * so the UI keeps the cursors it has travelled through and never invents a page
 * count: `hasNext` is known, the number of pages beyond it is not. `key` carries the
 * filters, and a change to it drops the cursor stack back to the first page.
 */
export function usePagedList<T, P extends PageOf<T> = PageOf<T>>(
  key: string,
  load: (cursor: string | null, signal: AbortSignal) => Promise<P>,
): PagedQueryState<T, P> {
  const loadRef = useRef(load);
  loadRef.current = load;
  const [pages, setPages] = useState<{ key: string; cursors: string[] }>({ key, cursors: [] });
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{
    payload: P | null;
    loading: boolean;
    error: ApiError | null;
  }>({ payload: null, loading: true, error: null });

  const cursors = pages.key === key ? pages.cursors : [];
  const cursor = cursors.length === 0 ? null : (cursors[cursors.length - 1] ?? null);
  const nextCursorRef = useRef<string | null>(null);
  nextCursorRef.current = state.payload === null ? null : state.payload.nextCursor;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    loadRef.current(cursor, controller.signal).then(
      (payload) => {
        if (active) setState({ payload, loading: false, error: null });
      },
      (cause: unknown) => {
        if (!active || controller.signal.aborted) return;
        setState({ payload: null, loading: false, error: toApiError(cause) });
      },
    );
    return () => {
      active = false;
      controller.abort();
    };
  }, [key, cursor, nonce]);

  const next = useCallback((): void => {
    const pendingCursor = nextCursorRef.current;
    if (pendingCursor === null) return;
    setPages((previous) => ({
      key,
      cursors: [...(previous.key === key ? previous.cursors : []), pendingCursor],
    }));
  }, [key]);

  const previous = useCallback((): void => {
    setPages((previous) => {
      const known = previous.key === key ? previous.cursors : [];
      return { key, cursors: known.slice(0, Math.max(0, known.length - 1)) };
    });
  }, [key]);

  const reload = useCallback((): void => {
    setPages({ key, cursors: [] });
    setNonce((current) => current + 1);
  }, [key]);

  return {
    items: state.payload === null ? [] : state.payload.items,
    nextCursor: state.payload === null ? null : state.payload.nextCursor,
    payload: state.payload,
    loading: state.loading,
    error: state.error,
    page: cursors.length + 1,
    hasNext: nextCursorRef.current !== null,
    next,
    previous,
    reload,
  };
}

export type MutationState = {
  pending: boolean;
  error: ApiError | null;
  /**
   * Runs one mutation through the api client. A success is announced with `success`;
   * a refusal is kept in `error` for the form to show. Cancelling the step-up modal
   * is not a failure: the promise resolves `null` and the form stays quiet.
   */
  run<T>(work: () => Promise<T>, success: string): Promise<T | null>;
  clear(): void;
};

export function useMutation(): MutationState {
  const { push } = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const run = useCallback(
    async <T,>(work: () => Promise<T>, success: string): Promise<T | null> => {
      setPending(true);
      setError(null);
      try {
        const result = await work();
        push(success, "success");
        return result;
      } catch (cause) {
        const failure = toApiError(cause);
        if (failure.code !== "STEP_UP_REQUIRED") setError(failure);
        return null;
      } finally {
        setPending(false);
      }
    },
    [push],
  );

  const clear = useCallback((): void => setError(null), []);

  return { pending, error, run, clear };
}
