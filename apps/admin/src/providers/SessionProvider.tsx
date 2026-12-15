import type {
  AdminLoginResponse,
  AdminProfile,
  StepUpRequiredDetail,
} from "@dr-pargal/contracts";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AdminApi, type ApiSessionBridge } from "../lib/api";
import { useRouter } from "../lib/router";
import { SessionClock, type LockReason } from "../lib/session";
import { StepUpModal } from "../components/auth/StepUpModal";

/**
 * SessionProvider owns the one place the access token exists: a ref in this
 * component. Nothing here writes it to storage (ADR-0024 §4).
 *
 * - Boot: the refresh cookie is exchanged once for an access token, so a reload
 *   keeps the session without a token ever being persisted.
 * - Idle and absolute bounds come from `SessionClock`; a lock clears the token and
 *   returns to `/signin?locked=<reason>`.
 * - The step-up modal is mounted here because the API client asks this provider for
 *   a token, and the provider is what can show the modal.
 */
export type SessionStatus = "checking" | "anonymous" | "active";

type SessionValue = {
  status: SessionStatus;
  admin: AdminProfile | null;
  api: AdminApi;
  /** Milliseconds left when the session is inside the five-minute warning window. */
  remainingMs: number;
  /** True when the last boot attempt could not restore a session. */
  startSignIn(email: string, password: string): Promise<AdminLoginResponse>;
  confirmSignIn(challenge: string, code: string): Promise<void>;
  signOut(): void;
};

const SessionContext = createContext<SessionValue | null>(null);

type Tokens = { accessToken: string | null; csrfToken: string | null };

const NO_TOKENS: Tokens = { accessToken: null, csrfToken: null };

export function SessionProvider({ children }: { children: ReactNode }): ReactNode {
  const { path, navigate } = useRouter();
  const tokensRef = useRef<Tokens>(NO_TOKENS);
  const clockRef = useRef<SessionClock | null>(null);

  const [status, setStatus] = useState<SessionStatus>("checking");
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [signedInAt, setSignedInAt] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);

  const [stepUpDetail, setStepUpDetail] = useState<StepUpRequiredDetail | null>(null);
  const [stepUpPending, setStepUpPending] = useState(false);
  const stepUpResolve = useRef<((token: string | null) => void) | null>(null);

  const openStepUp = useCallback(
    (detail: StepUpRequiredDetail): Promise<string | null> =>
      new Promise<string | null>((resolve) => {
        stepUpResolve.current = resolve;
        setStepUpDetail(detail);
      }),
    [],
  );

  const settleStepUp = useCallback((token: string | null): void => {
    const resolve = stepUpResolve.current;
    stepUpResolve.current = null;
    setStepUpDetail(null);
    setStepUpPending(false);
    resolve?.(token);
  }, []);

  const bridge = useMemo<ApiSessionBridge>(
    () => ({
      accessToken: () => tokensRef.current.accessToken,
      csrfToken: () => tokensRef.current.csrfToken,
      setSession: (session) => {
        tokensRef.current = {
          accessToken: session.accessToken,
          csrfToken: session.csrfToken,
        };
        if (session.admin !== undefined) setAdmin(session.admin);
      },
      clearSession: () => {
        tokensRef.current = NO_TOKENS;
        setAdmin(null);
      },
      requestStepUp: openStepUp,
    }),
    [openStepUp],
  );

  const api = useMemo(() => new AdminApi(bridge), [bridge]);

  // ------------------------------------------------------------------- boot
  const bootRef = useRef<Promise<boolean> | null>(null);
  const onSignInRoute = path === "/signin";
  const onEnrolRoute = path === "/enrol";

  useEffect(() => {
    if (onSignInRoute || onEnrolRoute || status !== "checking") return;
    if (bootRef.current === null) bootRef.current = api.refresh();
    let active = true;
    void bootRef.current.then((restored) => {
      if (!active) return;
      if (restored) {
        setSignedInAt(Date.now());
        setStatus("active");
      } else {
        setStatus("anonymous");
      }
    });
    return () => {
      active = false;
    };
  }, [api, onSignInRoute, onEnrolRoute, status]);

  const lock = useCallback(
    (reason: LockReason | null): void => {
      clockRef.current?.stop();
      tokensRef.current = NO_TOKENS;
      setAdmin(null);
      setSignedInAt(null);
      setRemainingMs(0);
      setStatus("anonymous");
      bootRef.current = null;
      // `locked=1` is the idle message the sign-in page reads; the absolute cap names
      // itself so the copy can differ (D1 §12.3).
      navigate(
        reason === null ? "/signin" : reason === "absolute" ? "/signin?locked=absolute" : "/signin?locked=1",
        { replace: true },
      );
    },
    [navigate],
  );

  // ------------------------------------------------------- idle / absolute cap
  useEffect(() => {
    if (status !== "active" || signedInAt === null) return;
    const clock = new SessionClock({
      onTick: (remaining) => setRemainingMs(remaining),
      onLock: (reason) => lock(reason),
    });
    clockRef.current = clock;
    clock.start(signedInAt);
    return () => {
      clock.stop();
      clockRef.current = null;
    };
  }, [status, signedInAt, lock]);

  // ---------------------------------------------------------------- auth flow
  const startSignIn = useCallback(
    async (email: string, password: string): Promise<AdminLoginResponse> => api.login(email, password),
    [api],
  );

  const confirmSignIn = useCallback(
    async (challenge: string, code: string): Promise<void> => {
      await api.confirm(challenge, code);
      setSignedInAt(Date.now());
      setStatus("active");
      navigate("/", { replace: true });
    },
    [api, navigate],
  );

  const signOut = useCallback((): void => {
    // A refused logout still ends the local session; the server bound remains.
    void api.logout().catch(() => undefined);
    lock(null);
  }, [api, lock]);

  const submitStepUp = useCallback(
    async (code: string): Promise<void> => {
      if (stepUpDetail === null) return;
      setStepUpPending(true);
      try {
        const result = await api.stepUp(stepUpDetail.action, code);
        settleStepUp(result.stepUpToken);
      } catch (error) {
        setStepUpPending(false);
        throw error;
      }
    },
    [api, settleStepUp, stepUpDetail],
  );

  const value = useMemo<SessionValue>(
    () => ({
      status,
      admin,
      api,
      remainingMs,
      startSignIn,
      confirmSignIn,
      signOut,
    }),
    [status, admin, api, remainingMs, startSignIn, confirmSignIn, signOut],
  );

  return (
    <SessionContext.Provider value={value}>
      {children}
      <StepUpModal
        detail={stepUpDetail}
        pending={stepUpPending}
        onCancel={() => settleStepUp(null)}
        onSubmit={submitStepUp}
      />
    </SessionContext.Provider>
  );
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (value === null) throw new Error("session_used_outside_provider");
  return value;
}
