import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  Keyboard,
  Linking,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import * as Clipboard from "expo-clipboard";
import { StatusBar } from "expo-status-bar";
import { loadAsync as loadFontsAsync } from "expo-font";
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from "@expo-google-fonts/ibm-plex-sans-arabic";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import type { DeviceListResponse } from "@dr-pargal/contracts";
import { dashboardTokens } from "@dr-pargal/design-tokens";
import type { Locale, MessageKey } from "@dr-pargal/i18n";
import { ApiError } from "./api/client";
import { consentAcceptance, type ConsentRequirementItem } from "./auth/consent";
import { checkConsent, type ConsentCheckResult } from "./auth/consent-check";
import { createDeviceManagement, type DeviceManagement } from "./auth/device-management";
import { ServicesProvider, type AppServices } from "./runtime/services";
import { decideGate, updateSheetVisible, type GateDecision, type GateFetch } from "./gate/app-gate";
import {
  applyNav,
  backDecision,
  barVisible,
  consentResolvedEvent,
  initialNav,
  type NavEvent,
  type NavState,
} from "./navigation/navigation";
import { createRuntime, kv } from "./runtime/native";
import {
  DEFAULT_PREFS,
  loadDismissedVersion,
  loadPrefs,
  readCachedConfig,
  saveDismissedVersion,
  savePrefs,
  writeCachedConfig,
} from "./session/prefs";
import { resolveThemeMode, type ThemeChoice } from "./design/theme-choice";
import { deviceLocaleFromSystem } from "./design/device-locale";
import { SessionError, type SessionSnapshot } from "./session/session";
import { InsetsProvider } from "./ui/insets";
import { UiProvider, createUiValue } from "./ui/UiProvider";
import { ScoopBar } from "./ui/ScoopBar";
import { Sheet } from "./ui/Sheet";
import { AppText } from "./ui/AppText";
import { Button } from "./ui/Button";
import { OfflineState } from "./ui/States";
import { Screen } from "./ui/Screen";
import type { OtpOutcome } from "./ui/OtpCode";
import { SplashGateScreen } from "./screens/SplashGateScreen";
import { LaunchScreen } from "./screens/LaunchScreen";
import { BootErrorScreen } from "./screens/BootErrorScreen";
import { WelcomeScreen } from "./screens/WelcomeScreen";
import { SignInScreen, type SignInOutcome } from "./screens/SignInScreen";
import { RegisterScreen } from "./screens/RegisterScreen";
import { VerifyEmailScreen } from "./screens/VerifyEmailScreen";
import { ForgotPasswordScreen } from "./screens/ForgotPasswordScreen";
import { ConsentGateScreen } from "./screens/ConsentGateScreen";
import { DeviceLimitScreen } from "./screens/DeviceLimitScreen";
import { DeviceManageScreen, SessionExpiredScreen } from "./screens/DeviceManageScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { CoursesScreen } from "./screens/CoursesScreen";
import { CourseDetailScreen } from "./screens/CourseDetailScreen";
import { SubscriptionScreen } from "./screens/SubscriptionScreen";
import { AccountScreen } from "./screens/AccountScreen";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/**
 * Hide the native splash with bounded retries: on a slow emulator cold start
 * the first hideAsync calls can reject before the native splash view is
 * attached; a single swallowed rejection leaves the splash covering an
 * interactive app. Retry for up to ~12 s and again once runtime services exist.
 */
function hideSplash(attempt = 0): void {
  void SplashScreen.hideAsync().catch(() => {
    if (attempt < 40) {
      setTimeout(() => hideSplash(attempt + 1), 300);
    }
  });
}

const SITE_URL = "https://pargal.ahmedsaleh.pro";
const CONSENT_RETRY_MS = 15_000;

const APP_FONTS = {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
};

function fontLoadError(error: unknown): Error {
  return error instanceof Error ? error : new Error("font load failed");
}

/**
 * Font-error surface shown at the app boundary. It resolves the stored
 * preference for locale/theme and keeps the truthful Retry action; Retry is
 * busy while the explicit font reload is in flight.
 */
function FontErrorSurface({
  prefs,
  deviceLocale,
  busy,
  onRetry,
}: {
  prefs: { locale: Locale | null; theme: ThemeChoice };
  deviceLocale: Locale;
  busy: boolean;
  onRetry: () => void;
}): ReactNode {
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme();
  const locale: Locale = prefs.locale ?? deviceLocale;
  const mode = resolveThemeMode(prefs.theme, scheme);
  return (
    <UiProvider locale={locale} mode={mode}>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
      <InsetsProvider value={{ top: insets.top, bottom: insets.bottom, left: insets.left, right: insets.right }}>
        <BootErrorScreen kind="boot" onRetry={onRetry} busy={busy} />
      </InsetsProvider>
    </UiProvider>
  );
}

export function App(): ReactNode {
  const [bootAttempt, setBootAttempt] = useState(0);
  const [fontAttempt, setFontAttempt] = useState(0);
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [fontError, setFontError] = useState<Error | null>(null);
  const [fontRetrying, setFontRetrying] = useState(false);
  const fontRetryingRef = useRef(false);
  const [bootState, setBootState] = useState<{
    prefs: { locale: Locale | null; theme: ThemeChoice };
    deviceLocale: Locale;
  } | null>(null);
  const pendingScheme = useColorScheme();

  // Explicit font loader: a failed load can be retried by incrementing the
  // attempt counter, which calls loadAsync again. `useFonts` only loads on
  // mount, so remounting AppRoot could never recover a font error.
  useEffect(() => {
    let cancelled = false;
    loadFontsAsync(APP_FONTS).then(
      () => {
        if (cancelled) return;
        fontRetryingRef.current = false;
        setFontError(null);
        setFontsLoaded(true);
        setFontRetrying(false);
      },
      (error: unknown) => {
        if (cancelled) return;
        fontRetryingRef.current = false;
        setFontError(fontLoadError(error));
        setFontRetrying(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [fontAttempt]);

  useEffect(() => {
    let cancelled = false;
    void loadPrefs(kv)
      .then((prefs) => {
        if (!cancelled) setBootState({ prefs, deviceLocale: deviceLocaleFromSystem() });
      })
      .catch(() => {
        if (!cancelled) setBootState({ prefs: DEFAULT_PREFS, deviceLocale: deviceLocaleFromSystem() });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (fontError !== null) hideSplash();
  }, [fontError]);

  const retryFonts = useCallback((): void => {
    if (fontRetryingRef.current) return;
    fontRetryingRef.current = true;
    setFontRetrying(true);
    setFontAttempt((value) => value + 1);
  }, []);

  // No branded React frame exists until stored preferences are read and fonts
  // have settled: the native splash stays up and the first launch frame
  // already has the stored locale/theme and bundled fonts (no theme/language
  // flip, no early fallback-font measurement that clips the wordmark). The
  // blank holding view uses the system splash background so an early-drawn
  // root view can never expose a black window frame.
  if (bootState === null) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor:
            pendingScheme === "dark" ? dashboardTokens.dark.bg : dashboardTokens.light.bg,
        }}
      />
    );
  }

  if (fontError !== null) {
    return (
      <SafeAreaProvider>
        <FontErrorSurface
          prefs={bootState.prefs}
          deviceLocale={bootState.deviceLocale}
          busy={fontRetrying}
          onRetry={retryFonts}
        />
      </SafeAreaProvider>
    );
  }

  if (!fontsLoaded) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor:
            pendingScheme === "dark" ? dashboardTokens.dark.bg : dashboardTokens.light.bg,
        }}
      />
    );
  }

  return (
    <SafeAreaProvider>
      <AppRoot
        key={bootAttempt}
        initialPrefs={bootState.prefs}
        deviceLocale={bootState.deviceLocale}
        onRetryBoot={() => {
          setBootAttempt((value) => value + 1);
        }}
      />
    </SafeAreaProvider>
  );
}

function ReconnectScreen({ onRetry }: { onRetry: () => void }): ReactNode {
  return (
    <Screen contentStyle={{ justifyContent: "center" }}>
      <OfflineState onRetry={onRetry} />
    </Screen>
  );
}

function AppRoot({
  initialPrefs,
  deviceLocale,
  onRetryBoot,
}: {
  initialPrefs: { locale: Locale | null; theme: ThemeChoice };
  deviceLocale: Locale;
  onRetryBoot: () => void;
}): ReactNode {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();

  const [localePref, setLocalePref] = useState<Locale | null>(initialPrefs.locale);
  const locale: Locale = localePref ?? deviceLocale;
  const systemScheme = useColorScheme();
  const [themeChoice, setThemeChoiceState] = useState<ThemeChoice>(initialPrefs.theme);
  const mode = resolveThemeMode(themeChoice, systemScheme);
  const [services, setServices] = useState<AppServices | null>(null);
  const [nav, setNav] = useState<NavState>(initialNav);
  const [decision, setDecision] = useState<GateDecision | null>(null);
  const [gateLoading, setGateLoading] = useState(true);
  const [sessionSnapshot, setSessionSnapshot] = useState<SessionSnapshot>({
    status: "signed_out",
  });
  const [pendingRequirement, setPendingRequirement] = useState<ConsentRequirementItem | null>(
    null,
  );
  const [managedDevices, setManagedDevices] = useState<DeviceListResponse | null>(null);
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);
  const [deviceEmail, setDeviceEmail] = useState<string | null>(null);
  const [welcomeNotice, setWelcomeNotice] = useState<MessageKey | null>(null);
  const [dismissedVersionCode, setDismissedVersionCode] = useState<number | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [bootFailure, setBootFailure] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [launchVisible, setLaunchVisible] = useState(true);
  const [launchStarted, setLaunchStarted] = useState(false);
  const [bootReady, setBootReady] = useState(false);
  const hideLaunch = useCallback((): void => setLaunchVisible(false), []);

  const localeRef = useRef<Locale>(locale);
  const localePrefRef = useRef<Locale | null>(initialPrefs.locale);
  const themeChoiceRef = useRef<ThemeChoice>(initialPrefs.theme);
  const servicesRef = useRef<AppServices | null>(null);
  const navRef = useRef<NavState>(initialNav);
  const dmRef = useRef<DeviceManagement | null>(null);
  const pendingRequirementRef = useRef<ConsentRequirementItem | null>(null);
  const dismissedRef = useRef<number | null>(null);
  const verifyEmailRef = useRef<string | null>(null);
  const deviceEmailRef = useRef<string | null>(null);
  const bootedRef = useRef(false);
  const mountedRef = useRef(true);
  const consentPendingRef = useRef(false);
  const consentRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const consentErrorRef = useRef(false);
  const consentCheckSeqRef = useRef(0);
  const consentCheckRef = useRef<(rt: AppServices, mode: "initial" | "resume") => Promise<void>>(
    async () => undefined,
  );

  localeRef.current = locale;
  localePrefRef.current = localePref;
  themeChoiceRef.current = themeChoice;
  servicesRef.current = services;
  navRef.current = nav;
  pendingRequirementRef.current = pendingRequirement;
  dismissedRef.current = dismissedVersionCode;
  verifyEmailRef.current = verifyEmail;
  deviceEmailRef.current = deviceEmail;
  consentErrorRef.current = consentError;

  const dispatch = useCallback((event: NavEvent): void => {
    setNav((current) => applyNav(current, event));
  }, []);

  const decide = useCallback(
    (
      config: GateDecision["config"],
      fetched: GateFetch,
      cached: boolean,
      retryAfterSeconds?: number,
    ): GateDecision => {
      const input = {
        config,
        fetched,
        cached,
        currentVersionCode: servicesRef.current?.versionCode ?? 1,
        dismissedVersionCode: dismissedRef.current,
        ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      };
      return decideGate(input);
    },
    [],
  );

  const refreshGate = useCallback(async (rt: AppServices): Promise<GateDecision> => {
    setGateLoading(true);
    let next: GateDecision;
    try {
      const config = await rt.api.getAppConfig({
        versionCode: rt.versionCode,
        platform: "android",
      });
      await writeCachedConfig(rt.kv, config).catch(() => undefined);
      next = decide(config, "ok", false);
    } catch (error) {
      const cachedConfig = await readCachedConfig(rt.kv).catch(() => null);
      if (error instanceof ApiError && error.code === "NOT_FOUND") {
        next = decide(cachedConfig, "not_found", cachedConfig !== null);
      } else if (error instanceof ApiError && error.code === "RATE_LIMITED") {
        next = decide(
          cachedConfig,
          "rate_limited",
          cachedConfig !== null,
          error.retryAfterSeconds,
        );
      } else {
        next = decide(cachedConfig, "offline", cachedConfig !== null);
      }
    }
    setDecision(next);
    setGateLoading(false);
    return next;
  }, [decide]);

  const clearConsentRetry = useCallback((): void => {
    if (consentRetryTimerRef.current !== null) {
      clearTimeout(consentRetryTimerRef.current);
      consentRetryTimerRef.current = null;
    }
  }, []);

  const runConsentCheck = async (
    rt: AppServices,
    mode: "initial" | "resume",
  ): Promise<void> => {
    const seq = (consentCheckSeqRef.current += 1);
    const startState = rt.session.getState();
    const startIdentity =
      startState.status === "signed_in" || startState.status === "reconnect"
        ? startState.user.id
        : null;
    const currentSignedIn = (): boolean => {
      if (!mountedRef.current || seq !== consentCheckSeqRef.current) return false;
      if (startIdentity === null) return false;
      const current = rt.session.getState();
      return current.status === "signed_in" && current.user.id === startIdentity;
    };
    const currentAfterSessionError = (): boolean => {
      if (!mountedRef.current || seq !== consentCheckSeqRef.current) return false;
      if (startIdentity === null) return false;
      const current = rt.session.getState();
      if (current.status === "signed_out") return false;
      if (current.status === "signed_in" || current.status === "reconnect") {
        return current.user.id === startIdentity;
      }
      // The expired state can be the effect of the session error being routed.
      return true;
    };

    let result: ConsentCheckResult;
    try {
      result = await checkConsent(rt.api, rt.session);
    } catch (error) {
      if (error instanceof SessionError) {
        if (!currentAfterSessionError()) return;
        clearConsentRetry();
        consentPendingRef.current = false;
        setConsentError(false);
        dispatch({
          type: error.code === "SESSION_EXPIRED" ? "session_expired" : "reconnect",
        });
        return;
      }
      if (!currentSignedIn()) return;
      result = { status: "error" };
    }
    if (!currentSignedIn()) return;

    const routeNow = navRef.current.route;
    if (result.status === "required") {
      clearConsentRetry();
      consentPendingRef.current = false;
      setConsentError(false);
      if (routeNow.name === "maintenance" || routeNow.name === "essential_update") return;
      setPendingRequirement(result.requirement);
      pendingRequirementRef.current = result.requirement;
      if (mode === "initial") {
        dispatch({
          type: "signed_in",
          consentRequired: true,
          textVersion: result.requirement.textVersion,
        });
      } else {
        dispatch({ type: "consent_required", textVersion: result.requirement.textVersion });
      }
      return;
    }
    if (result.status === "granted") {
      clearConsentRetry();
      consentPendingRef.current = false;
      setConsentError(false);
      setPendingRequirement(null);
      pendingRequirementRef.current = null;
      const event = consentResolvedEvent(routeNow, "granted");
      if (event !== null) dispatch(event);
      return;
    }
    if (result.status === "offline") {
      // Unknown, not "required": keep the student in the shell offline (or on
      // the current valid route), clear any error overlay, and recheck on
      // foreground resume and a bounded foreground retry.
      consentPendingRef.current = true;
      setConsentError(false);
      const event = consentResolvedEvent(routeNow, "offline");
      if (event !== null) dispatch(event);
      if (consentRetryTimerRef.current === null) {
        consentRetryTimerRef.current = setTimeout(() => {
          consentRetryTimerRef.current = null;
          if (!mountedRef.current || !consentPendingRef.current) return;
          const current = servicesRef.current;
          if (!current || current.session.getState().status !== "signed_in") return;
          void consentCheckRef.current(current, "resume");
        }, CONSENT_RETRY_MS);
      }
      return;
    }
    // Non-offline failure: fail closed to a truthful retry screen, never shell.
    clearConsentRetry();
    consentPendingRef.current = false;
    setConsentError(true);
  };
  consentCheckRef.current = runConsentCheck;

  const afterAuthenticated = useCallback(async (rt: AppServices): Promise<void> => {
    await consentCheckRef.current(rt, "initial");
  }, []);

  const resolveSession = useCallback(async (rt: AppServices): Promise<void> => {
    const result = await rt.session.restore();
    if (result === "signed_in") {
      await afterAuthenticated(rt);
    } else if (result === "expired") {
      dispatch({ type: "session_expired" });
    } else if (result === "reconnect") {
      dispatch({ type: "reconnect" });
    } else {
      dispatch({ type: "gate_ready", signedIn: false });
    }
  }, [afterAuthenticated, dispatch]);

  const retryGate = useCallback(async (): Promise<void> => {
    const rt = servicesRef.current;
    if (!rt) return;
    const gate = await refreshGate(rt);
    if (gate.screen === "maintenance" || gate.screen === "essential_update") {
      dispatch({ type: "gate_blocked", screen: gate.screen });
      return;
    }
    const current = navRef.current.route.name;
    if (current === "maintenance" || current === "essential_update") {
      await resolveSession(rt);
    }
  }, [dispatch, refreshGate, resolveSession]);

  const resumeCheck = useCallback(async (): Promise<void> => {
    const rt = servicesRef.current;
    if (!rt || !bootedRef.current) return;
    const gate = await refreshGate(rt);
    if (gate.screen === "maintenance" || gate.screen === "essential_update") {
      dispatch({ type: "gate_blocked", screen: gate.screen });
      return;
    }
    const current = navRef.current.route.name;
    if (current === "maintenance" || current === "essential_update") {
      await resolveSession(rt);
    }
    if (rt.session.getState().status === "signed_in") {
      await consentCheckRef.current(rt, "resume");
    }
  }, [dispatch, refreshGate, resolveSession]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearConsentRetry();
    };
  }, [clearConsentRetry]);

  useEffect(() => {
    // AppRoot only mounts after stored prefs and fonts are settled and the
    // launch screen has rendered. Wait two frames so the first React frame is
    // on screen before the native splash leaves, then hand off with no gap.
    let cancelled = false;
    let cancelSecond: (() => void) | null = null;
    const nextFrame = (callback: () => void): (() => void) => {
      if (typeof requestAnimationFrame === "function") {
        const id = requestAnimationFrame(callback);
        return () => {
          cancelAnimationFrame(id);
        };
      }
      const id = setTimeout(callback, 16);
      return () => {
        clearTimeout(id);
      };
    };
    const cancelFirst = nextFrame(() => {
      if (cancelled) return;
      cancelSecond = nextFrame(() => {
        if (!cancelled) {
          hideSplash();
          setLaunchStarted(true);
        }
      });
    });
    return () => {
      cancelled = true;
      cancelFirst();
      cancelSecond?.();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const storedDismissed = await loadDismissedVersion(kv).catch(() => null);
        if (cancelled) return;
        if (storedDismissed !== null) {
          dismissedRef.current = storedDismissed;
          setDismissedVersionCode(storedDismissed);
        }
        const rt = await createRuntime(
          () => localeRef.current,
          (snapshot) => {
            if (!cancelled) setSessionSnapshot(snapshot);
          },
        );
        if (cancelled) return;
        const servicesValue: AppServices = {
          ...rt,
          locale: () => localeRef.current,
          notifySessionExpired: () => dispatch({ type: "session_expired" }),
          notifySessionReconnect: () => dispatch({ type: "reconnect" }),
        };
        servicesRef.current = servicesValue;
        setServices(servicesValue);
        dmRef.current = createDeviceManagement({ api: rt.api, deviceId: rt.device.deviceId });
        const gate = await refreshGate(servicesValue);
        if (cancelled) return;
        if (gate.screen === "maintenance" || gate.screen === "essential_update") {
          dispatch({ type: "gate_blocked", screen: gate.screen });
          bootedRef.current = true;
          setBootReady(true);
          return;
        }
        await resolveSession(servicesValue);
        if (cancelled) return;
        bootedRef.current = true;
        setBootReady(true);
      } catch {
        if (!cancelled) {
          hideSplash();
          setBootFailure(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dispatch, refreshGate, resolveSession]);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (mounted) setReducedMotion(value);
    });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      setReducedMotion(value);
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void resumeCheck();
    });
    return () => subscription.remove();
  }, [resumeCheck]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      // The retry surface owns the screen; back never sneaks into the shell
      // behind it (Retry and Sign out are the explicit actions).
      if (consentErrorRef.current) return true;
      const decision = backDecision(navRef.current);
      if (!decision.handled) return false;
      if ("event" in decision && decision.event !== undefined) {
        if (decision.event.type === "device_done") {
          dmRef.current?.clear();
          setManagedDevices(null);
        }
        dispatch(decision.event);
      }
      return true;
    });
    return () => subscription.remove();
  }, [dispatch]);

  const loadConsentRequirements = useCallback(async (): Promise<ConsentRequirementItem[]> => {
    const rt = servicesRef.current;
    if (!rt) throw new Error("services not ready");
    const response = await rt.api.getConsentRequirements();
    return response.items;
  }, []);

  const submitSignIn = useCallback(async (email: string, password: string): Promise<SignInOutcome> => {
    const rt = servicesRef.current;
    if (!rt) throw new Error("services not ready");
    try {
      await rt.session.signIn(email, password);
      await afterAuthenticated(rt);
      return "ok";
    } catch (error) {
      if (error instanceof ApiError && error.code === "DEVICE_LIMIT_REACHED") {
        setDeviceEmail(email);
        deviceEmailRef.current = email;
        dispatch({ type: "device_limit", email });
        return "device_limit";
      }
      if (error instanceof ApiError && error.code === "EMAIL_NOT_VERIFIED") {
        setVerifyEmail(email);
        verifyEmailRef.current = email;
        dispatch({ type: "registered", email });
        void rt.api.resendVerification(email).catch(() => undefined);
        return "not_verified";
      }
      throw error;
    }
  }, [afterAuthenticated, dispatch]);

  const submitRegister = useCallback(async (input: {
    email: string;
    password: string;
    name: string | undefined;
    requirement: ConsentRequirementItem;
  }): Promise<void> => {
    const rt = servicesRef.current;
    if (!rt) throw new Error("services not ready");
    await rt.api.register({
      email: input.email,
      password: input.password,
      ...(input.name !== undefined ? { name: input.name } : {}),
      locale: localeRef.current,
      device: {
        deviceId: rt.device.deviceId,
        platform: "android",
        appVersion: rt.appVersion,
        locale: localeRef.current,
      },
      consent: consentAcceptance(input.requirement),
    });
    setVerifyEmail(input.email);
    verifyEmailRef.current = input.email;
    dispatch({ type: "registered", email: input.email });
  }, [dispatch]);

  const verifyCode = useCallback(async (code: string): Promise<OtpOutcome> => {
    const rt = servicesRef.current;
    const email = verifyEmailRef.current;
    if (!rt || !email) return "rejected";
    try {
      await rt.session.verifyEmail(email, code);
      await afterAuthenticated(rt);
      return "success";
    } catch (error) {
      if (error instanceof ApiError) {
        switch (error.code) {
          case "INVALID_VERIFICATION_CODE":
            return "invalid";
          case "RATE_LIMITED":
            return "rate_limited";
          case "NETWORK":
          case "TIMEOUT":
            return "network";
          case "DEVICE_LIMIT_REACHED":
            setDeviceEmail(email);
            deviceEmailRef.current = email;
            dispatch({ type: "device_limit", email });
            return "rejected";
          default:
            return "rejected";
        }
      }
      return "rejected";
    }
  }, [afterAuthenticated, dispatch]);

  const resendVerification = useCallback(async (): Promise<void> => {
    const rt = servicesRef.current;
    const email = verifyEmailRef.current;
    if (!rt || !email) throw new Error("missing verification context");
    await rt.api.resendVerification(email);
  }, []);

  const acceptConsent = useCallback(async (): Promise<void> => {
    const rt = servicesRef.current;
    const requirement = pendingRequirementRef.current;
    if (!rt || !requirement) throw new Error("missing consent requirement");
    await rt.session.request((token) =>
      rt.api.acceptConsent(token, { acceptances: [consentAcceptance(requirement)] }),
    );
    // Invalidate any consent check that started before this acceptance so a
    // stale result cannot re-gate the student after the server accepted.
    consentCheckSeqRef.current += 1;
    clearConsentRetry();
    consentPendingRef.current = false;
    setConsentError(false);
    setPendingRequirement(null);
    pendingRequirementRef.current = null;
    dispatch({ type: "consent_accepted" });
  }, [clearConsentRetry, dispatch]);

  const deviceLimitVerify = useCallback(async (code: string): Promise<OtpOutcome> => {
    const dm = dmRef.current;
    const email = deviceEmailRef.current;
    if (!dm || !email) return "rejected";
    try {
      const list = await dm.verify(email, code);
      setManagedDevices(list);
      dispatch({ type: "device_manage" });
      return "success";
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === "INVALID_VERIFICATION_CODE") return "invalid";
        if (error.code === "RATE_LIMITED") return "rate_limited";
        if (error.code === "NETWORK" || error.code === "TIMEOUT") return "network";
      }
      return "rejected";
    }
  }, [dispatch]);

  const deviceLimitResend = useCallback((): void => {
    dispatch({ type: "go", to: { name: "signin" } });
  }, [dispatch]);

  const deviceRevoke = useCallback(async (deviceId: string): Promise<void> => {
    const dm = dmRef.current;
    if (!dm) throw new Error("no device session");
    await dm.revoke(deviceId);
    const list = await dm.list();
    setManagedDevices(list);
  }, []);

  const deviceDone = useCallback((): void => {
    dmRef.current?.clear();
    setManagedDevices(null);
    dispatch({ type: "device_done" });
  }, [dispatch]);

  const changeLocale = useCallback(async (next: Locale): Promise<void> => {
    localeRef.current = next;
    localePrefRef.current = next;
    setLocalePref(next);
    const rt = servicesRef.current;
    if (!rt) return;
    await savePrefs(rt.kv, { locale: next, theme: themeChoiceRef.current }).catch(() => undefined);
    if (rt.session.getState().status === "signed_in") {
      try {
        const updated = await rt.session.request((token) =>
          rt.api.updateMe(token, { locale: next }),
        );
        await rt.session.updateStoredUser(updated.user);
      } catch {
        // local preference stands; the server copy can update on the next save
      }
    }
  }, []);

  const changeThemeChoice = useCallback((next: ThemeChoice): void => {
    themeChoiceRef.current = next;
    setThemeChoiceState(next);
    const rt = servicesRef.current;
    if (rt) void savePrefs(rt.kv, { locale: localePrefRef.current, theme: next }).catch(() => undefined);
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    const rt = servicesRef.current;
    if (!rt) return;
    consentCheckSeqRef.current += 1;
    const result = await rt.session.signOut();
    clearConsentRetry();
    consentPendingRef.current = false;
    setConsentError(false);
    setPendingRequirement(null);
    pendingRequirementRef.current = null;
    dmRef.current?.clear();
    setManagedDevices(null);
    if (result.serverLogoutFailed) setWelcomeNotice("account.signOut.error");
    dispatch({ type: "signed_out" });
  }, [clearConsentRetry, dispatch]);

  const ui = createUiValue(locale, mode, themeChoice);
  const route = nav.route;
  const sheetVisible =
    updateSheetVisible(decision, route.name) &&
    decision !== null &&
    decision.versionGate !== null &&
    decision.versionGate.latestVersionCode !== dismissedVersionCode;

  const dismissUpdate = (versionCode: number | null): void => {
    setDismissedVersionCode(versionCode);
    dismissedRef.current = versionCode;
    const rt = servicesRef.current;
    if (rt !== null && versionCode !== null) {
      void saveDismissedVersion(rt.kv, versionCode).catch(() => undefined);
    }
  };

  const renderRoute = (): ReactNode => {
    if (services === null) return null;
    switch (route.name) {
      case "splash":
        // The launch overlay owns the first surface until boot is ready.
        return null;
      case "maintenance":
      case "essential_update":
        return (
          <SplashGateScreen
            decision={decision}
            loading={gateLoading}
            onRetry={() => {
              void retryGate();
            }}
            onUpdate={(url) => {
              void Linking.openURL(url);
            }}
          />
        );
      case "welcome":
        return (
          <WelcomeScreen
            onSignIn={() => {
              setWelcomeNotice(null);
              dispatch({ type: "go", to: { name: "signin" } });
            }}
            onCreateAccount={() => {
              setWelcomeNotice(null);
              dispatch({ type: "go", to: { name: "register" } });
            }}
            notice={welcomeNotice !== null ? ui.t(welcomeNotice) : undefined}
          />
        );
      case "signin":
        return (
          <SignInScreen
            onSubmit={submitSignIn}
            onForgot={() => dispatch({ type: "go", to: { name: "forgot" } })}
            onCreateAccount={() => dispatch({ type: "go", to: { name: "register" } })}
            onBack={() => dispatch({ type: "go", to: { name: "welcome" } })}
          />
        );
      case "register":
        return (
          <RegisterScreen
            loadRequirements={loadConsentRequirements}
            onSubmit={submitRegister}
            onBack={() => dispatch({ type: "go", to: { name: "welcome" } })}
            onSignIn={() => dispatch({ type: "go", to: { name: "signin" } })}
          />
        );
      case "verify":
        return (
          <VerifyEmailScreen
            email={route.email}
            onVerify={verifyCode}
            onResend={resendVerification}
            onChangeEmail={() => dispatch({ type: "go", to: { name: "register" } })}
            readClipboard={() => Clipboard.getStringAsync()}
          />
        );
      case "forgot":
        return (
          <ForgotPasswordScreen
            onRequest={async (email) => {
              await services!.api.requestPasswordReset(email);
            }}
            onConfirm={async (token, newPassword) => {
              await services!.api.confirmPasswordReset(token, newPassword);
            }}
            onBack={() => dispatch({ type: "go", to: { name: "signin" } })}
          />
        );
      case "consent_gate":
        return (
          <ConsentGateScreen
            onAccept={acceptConsent}
            onSignOut={() => {
              void signOut();
            }}
          />
        );
      case "device_limit":
        return (
          <DeviceLimitScreen
            email={route.email}
            onVerifyCode={deviceLimitVerify}
            onResend={deviceLimitResend}
            onBack={() => dispatch({ type: "go", to: { name: "signin" } })}
            readClipboard={() => Clipboard.getStringAsync()}
          />
        );
      case "device_manage":
        return managedDevices !== null && services !== null ? (
          <DeviceManageScreen
            list={managedDevices}
            currentDeviceId={services.device.deviceId}
            onRevoke={deviceRevoke}
            onDone={deviceDone}
          />
        ) : (
          <SplashGateScreen
            decision={decision}
            loading
            onRetry={() => undefined}
            onUpdate={() => undefined}
          />
        );
      case "reconnect":
        return (
          <ReconnectScreen
            onRetry={() => {
              void (async () => {
                const rt = servicesRef.current;
                if (!rt) return;
                const result = await rt.session.retry();
                if (result === "ok") {
                  await afterAuthenticated(rt);
                } else if (result === "expired") {
                  dispatch({ type: "session_expired" });
                }
              })();
            }}
          />
        );
      case "session_expired":
        return (
          <SessionExpiredScreen
            onSignIn={() => dispatch({ type: "session_expired_sign_in" })}
          />
        );
      case "course_detail":
        return (
          <CourseDetailScreen
            courseId={route.courseId}
            onBack={() => dispatch({ type: "close_course" })}
          />
        );
      case "shell": {
        const user =
          sessionSnapshot.status === "signed_in" || sessionSnapshot.status === "reconnect"
            ? sessionSnapshot.user
            : null;
        if (user === null) {
          return (
            <SplashGateScreen
              decision={decision}
              loading
              onRetry={() => undefined}
              onUpdate={() => undefined}
            />
          );
        }
        switch (route.tab) {
          case "home":
            return (
              <HomeScreen
                user={user}
                onOpenCourse={(courseId) => dispatch({ type: "open_course", courseId })}
                onViewCourses={() => dispatch({ type: "select_tab", tab: "courses" })}
              />
            );
          case "courses":
            return (
              <CoursesScreen
                onOpenCourse={(courseId) => dispatch({ type: "open_course", courseId })}
              />
            );
          case "subscription":
            return <SubscriptionScreen />;
          case "account":
            return (
              <AccountScreen
                user={user}
                appVersion={services?.appVersion ?? "1.0.0"}
                onSignOut={signOut}
                onChangeLocale={changeLocale}
                onChangeTheme={changeThemeChoice}
                onOpenSite={() => {
                  void Linking.openURL(SITE_URL);
                }}
              />
            );
          default:
            return null;
        }
      }
      default:
        return null;
    }
  };

  const insetsValue = { top: insets.top, bottom: insets.bottom, left: insets.left, right: insets.right };
  const statusBarStyle = mode === "dark" ? "light" : "dark";

  if (bootFailure) {
    return (
      <UiProvider locale={locale} mode={mode}>
        <StatusBar style={statusBarStyle} />
        <InsetsProvider value={insetsValue}>
          <BootErrorScreen kind="boot" onRetry={onRetryBoot} />
        </InsetsProvider>
      </UiProvider>
    );
  }

  if (consentError) {
    return (
      <UiProvider locale={locale} mode={mode}>
        <StatusBar style={statusBarStyle} />
        <InsetsProvider value={insetsValue}>
          <BootErrorScreen
            kind="consent"
            onRetry={() => {
              const rt = servicesRef.current;
              if (rt !== null) void consentCheckRef.current(rt, "resume");
              else onRetryBoot();
            }}
            onSignOut={() => {
              void signOut();
            }}
          />
        </InsetsProvider>
      </UiProvider>
    );
  }

  const showBar = barVisible(nav, keyboardVisible) && route.name === "shell";

  return (
    <UiProvider
      locale={locale}
      mode={mode}
      themeChoice={themeChoice}
      onLocaleChange={(next) => {
        void changeLocale(next);
      }}
      onThemeChoiceChange={changeThemeChoice}
    >
      <InsetsProvider
        value={{ top: insets.top, bottom: insets.bottom, left: insets.left, right: insets.right }}
      >
        <ServicesProvider value={services}>
          <View
            style={{
              flex: 1,
              backgroundColor: ui.theme.colors.bg,
              direction: ui.dir,
            }}
          >
            <StatusBar style={statusBarStyle} />
            {renderRoute()}
            {showBar ? (
              <ScoopBar
                width={window.width}
                insetBottom={insets.bottom}
                activeTab={route.tab}
                onSelect={(tab) => dispatch({ type: "select_tab", tab })}
                reducedMotion={reducedMotion}
              />
            ) : null}
            {sheetVisible && decision !== null && decision.versionGate !== null ? (
              <Sheet
                visible
                title={ui.t("gate.update.title")}
                onClose={() => {
                  const latest = decision.versionGate?.latestVersionCode ?? null;
                  dismissUpdate(latest);
                }}
                testID="update-sheet"
              >
                <AppText role="body" color="text-muted">
                  {ui.t("gate.update.body")}
                </AppText>
                {decision.versionGate.releaseNotesUrl !== null ? (
                  <Button
                    label={ui.t("gate.update.notes")}
                    variant="ghost"
                    onPress={() => {
                      const url = decision.versionGate?.releaseNotesUrl;
                      if (url) void Linking.openURL(url);
                    }}
                  />
                ) : null}
                <Button
                  label={ui.t("update.action.update")}
                  onPress={() => {
                    const url = decision.versionGate?.apkUrl;
                    if (url) void Linking.openURL(url);
                  }}
                />
                <Button
                  label={ui.t("update.action.later")}
                  variant="secondary"
                  onPress={() => {
                    dismissUpdate(decision.versionGate?.latestVersionCode ?? null);
                  }}
                  testID="update-later"
                />
              </Sheet>
            ) : null}
            {launchVisible ? (
              <LaunchScreen
                active={launchStarted}
                ready={bootReady}
                reducedMotion={reducedMotion}
                onHidden={hideLaunch}
              />
            ) : null}
          </View>
        </ServicesProvider>
      </InsetsProvider>
    </UiProvider>
  );
}
