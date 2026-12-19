import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  AppState,
  Keyboard,
  Linking,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import * as Clipboard from "expo-clipboard";
import { useFonts } from "expo-font";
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
import type { Locale, MessageKey } from "@dr-pargal/i18n";
import type { ThemeMode } from "@dr-pargal/design-tokens";
import { ApiError } from "./api/client";
import {
  activeConsentRequirement,
  consentAcceptance,
  needsConsentGate,
  type ConsentRequirementItem,
} from "./auth/consent";
import { createDeviceManagement, type DeviceManagement } from "./auth/device-management";
import { ServicesProvider, type AppServices } from "./runtime/services";
import { decideGate, type GateDecision, type GateFetch } from "./gate/app-gate";
import {
  applyNav,
  barVisible,
  initialNav,
  type NavEvent,
  type NavState,
} from "./navigation/navigation";
import { createRuntime, kv } from "./runtime/native";
import { loadPrefs, readCachedConfig, savePrefs, writeCachedConfig } from "./session/prefs";
import type { SessionSnapshot } from "./session/session";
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

export function App(): ReactNode {
  return (
    <SafeAreaProvider>
      <AppRoot />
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

function AppRoot(): ReactNode {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [fontsLoaded] = useFonts({
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_600SemiBold,
    IBMPlexSansArabic_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const [locale, setLocale] = useState<Locale>("ar");
  const [mode, setMode] = useState<ThemeMode>("light");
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

  const localeRef = useRef<Locale>("ar");
  const modeRef = useRef<ThemeMode>("light");
  const servicesRef = useRef<AppServices | null>(null);
  const navRef = useRef<NavState>(initialNav);
  const dmRef = useRef<DeviceManagement | null>(null);
  const pendingRequirementRef = useRef<ConsentRequirementItem | null>(null);
  const dismissedRef = useRef<number | null>(null);
  const verifyEmailRef = useRef<string | null>(null);
  const deviceEmailRef = useRef<string | null>(null);
  const bootedRef = useRef(false);

  localeRef.current = locale;
  modeRef.current = mode;
  servicesRef.current = services;
  navRef.current = nav;
  pendingRequirementRef.current = pendingRequirement;
  dismissedRef.current = dismissedVersionCode;
  verifyEmailRef.current = verifyEmail;
  deviceEmailRef.current = deviceEmail;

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

  const afterAuthenticated = useCallback(async (rt: AppServices): Promise<void> => {
    try {
      const [requirements, records] = await Promise.all([
        rt.api.getConsentRequirements(),
        rt.session.request((token) => rt.api.listConsentRecords(token)),
      ]);
      const requirement = activeConsentRequirement(requirements.items);
      if (requirement !== null && needsConsentGate(requirement, records.items)) {
        setPendingRequirement(requirement);
        pendingRequirementRef.current = requirement;
        dispatch({
          type: "signed_in",
          consentRequired: true,
          textVersion: requirement.textVersion,
        });
        return;
      }
    } catch {
      // Consent check could not complete (e.g. offline); the shell opens and the
      // check runs again on the next authenticated refresh.
    }
    setPendingRequirement(null);
    pendingRequirementRef.current = null;
    dispatch({ type: "signed_in", consentRequired: false });
  }, [dispatch]);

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
  }, [dispatch, refreshGate, resolveSession]);

  useEffect(() => {
    if (!fontsLoaded) return;
    hideSplash();
    let cancelled = false;
    void (async () => {
      const prefs = await loadPrefs(kv).catch(() => ({ locale: "ar" as const, mode: "light" as const }));
      if (cancelled) return;
      localeRef.current = prefs.locale;
      modeRef.current = prefs.mode;
      setLocale(prefs.locale);
      setMode(prefs.mode);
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
        return;
      }
      await resolveSession(servicesValue);
      bootedRef.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [fontsLoaded, dispatch, refreshGate, resolveSession]);

  useEffect(() => {
    if (services !== null) hideSplash();
  }, [services]);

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
    setPendingRequirement(null);
    pendingRequirementRef.current = null;
    dispatch({ type: "consent_accepted" });
  }, [dispatch]);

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
    setLocale(next);
    const rt = servicesRef.current;
    if (!rt) return;
    await savePrefs(rt.kv, { locale: next, mode: modeRef.current }).catch(() => undefined);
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

  const changeMode = useCallback((next: ThemeMode): void => {
    modeRef.current = next;
    setMode(next);
    const rt = servicesRef.current;
    if (rt) void savePrefs(rt.kv, { locale: localeRef.current, mode: next }).catch(() => undefined);
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    const rt = servicesRef.current;
    if (!rt) return;
    const result = await rt.session.signOut();
    dmRef.current?.clear();
    setManagedDevices(null);
    if (result.serverLogoutFailed) setWelcomeNotice("account.signOut.error");
    dispatch({ type: "signed_out" });
  }, [dispatch]);

  const ui = createUiValue(locale, mode);
  const route = nav.route;
  const sheetVisible =
    decision !== null &&
    decision.updateSheet &&
    decision.versionGate !== null &&
    decision.versionGate.latestVersionCode !== dismissedVersionCode;

  const renderRoute = (): ReactNode => {
    if (decision === null) {
      return (
        <SplashGateScreen
          decision={null}
          loading
          onRetry={() => undefined}
          onUpdate={() => undefined}
        />
      );
    }
    switch (route.name) {
      case "splash":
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
            loadRequirements={() =>
              services!.api.getConsentRequirements().then((response) => response.items)
            }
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
            textVersion={route.textVersion}
            textSha256={pendingRequirement?.textSha256}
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
                onChangeTheme={changeMode}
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

  if (!fontsLoaded || services === null) {
    return <View style={{ flex: 1, backgroundColor: ui.theme.colors.bg }} />;
  }

  const showBar = barVisible(nav, keyboardVisible) && route.name === "shell";

  return (
    <UiProvider
      locale={locale}
      mode={mode}
      onLocaleChange={(next) => {
        void changeLocale(next);
      }}
      onModeChange={changeMode}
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
                  setDismissedVersionCode(latest);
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
                    setDismissedVersionCode(decision.versionGate?.latestVersionCode ?? null);
                  }}
                  testID="update-later"
                />
              </Sheet>
            ) : null}
          </View>
        </ServicesProvider>
      </InsetsProvider>
    </UiProvider>
  );
}
