/**
 * Pure navigation state machine. It is the one place that decides which screen
 * is shown and whether the bottom bar exists (absent on auth, gate, consent,
 * device, session and course-detail screens, and while the keyboard is open).
 */
export const TABS = ["home", "courses", "subscription", "account"] as const;
export type Tab = (typeof TABS)[number];

export type NavRoute =
  | { name: "splash" }
  | { name: "welcome" }
  | { name: "signin" }
  | { name: "register" }
  | { name: "verify"; email: string }
  | { name: "forgot" }
  | { name: "consent_gate"; textVersion: string; next: "shell" | "welcome" }
  | { name: "device_limit"; email: string }
  | { name: "device_manage"; email: string }
  | { name: "device_list" }
  | { name: "shell"; tab: Tab }
  | { name: "course_detail"; courseId: string; tab: Tab }
  | { name: "session_expired" }
  | { name: "reconnect" }
  | { name: "essential_update" }
  | { name: "maintenance" };

export type NavState = { route: NavRoute };

export const initialNav: NavState = { route: { name: "splash" } };

export type NavEvent =
  | { type: "gate_ready"; signedIn?: boolean; consentRequired?: boolean; textVersion?: string }
  | { type: "gate_blocked"; screen: "essential_update" | "maintenance" }
  | { type: "go"; to: NavRoute }
  | { type: "registered"; email: string }
  | { type: "signed_in"; consentRequired: boolean; textVersion?: string }
  | { type: "consent_accepted" }
  | { type: "consent_required"; textVersion: string }
  | { type: "open_course"; courseId: string }
  | { type: "close_course" }
  | { type: "select_tab"; tab: Tab }
  | { type: "device_limit"; email: string }
  | { type: "device_manage" }
  | { type: "device_done" }
  | { type: "device_list" }
  | { type: "session_expired" }
  | { type: "session_expired_sign_in" }
  | { type: "reconnect" }
  | { type: "signed_out" };

const shell = (tab: Tab = "home"): NavState => ({ route: { name: "shell", tab } });

export function applyNav(state: NavState, event: NavEvent): NavState {
  switch (event.type) {
    case "gate_ready":
      if (event.signedIn) {
        if (event.consentRequired) {
          return {
            route: { name: "consent_gate", textVersion: event.textVersion ?? "", next: "shell" },
          };
        }
        return shell("home");
      }
      return { route: { name: "welcome" } };
    case "gate_blocked":
      return { route: { name: event.screen } };
    case "go":
      return { route: event.to };
    case "registered":
      return { route: { name: "verify", email: event.email } };
    case "signed_in":
      if (event.consentRequired) {
        return {
          route: { name: "consent_gate", textVersion: event.textVersion ?? "", next: "shell" },
        };
      }
      return shell("home");
    case "consent_accepted":
      if (state.route.name === "consent_gate") {
        return state.route.next === "welcome"
          ? { route: { name: "welcome" } }
          : shell("home");
      }
      return state;
    case "consent_required":
      return { route: { name: "consent_gate", textVersion: event.textVersion, next: "shell" } };
    case "open_course": {
      const tab = state.route.name === "shell" ? state.route.tab : "courses";
      return { route: { name: "course_detail", courseId: event.courseId, tab } };
    }
    case "close_course":
      if (state.route.name === "course_detail") return shell(state.route.tab);
      return state;
    case "select_tab":
      return shell(event.tab);
    case "device_limit":
      return { route: { name: "device_limit", email: event.email } };
    case "device_manage":
      if (state.route.name === "device_limit") {
        return { route: { name: "device_manage", email: state.route.email } };
      }
      return state;
    case "device_done":
      return { route: { name: "signin" } };
    case "device_list":
      return { route: { name: "device_list" } };
    case "session_expired":
      return { route: { name: "session_expired" } };
    case "session_expired_sign_in":
      return { route: { name: "signin" } };
    case "reconnect":
      return { route: { name: "reconnect" } };
    case "signed_out":
      return { route: { name: "welcome" } };
    default:
      return state;
  }
}

export function barVisible(state: NavState, keyboardVisible: boolean): boolean {
  return state.route.name === "shell" && !keyboardVisible;
}

export type ConsentLandingOutcome = "granted" | "offline";

/**
 * Where a signed-in student lands after an authoritative consent outcome.
 * A pre-entry route (boot splash, auth or device surface) enters the shell;
 * an established consent gate continues only on a grant; shell, course detail
 * and the blocking gate screens keep their route. `null` means no navigation.
 */
export function consentResolvedEvent(
  route: NavRoute,
  outcome: ConsentLandingOutcome,
): NavEvent | null {
  if (route.name === "consent_gate") {
    return outcome === "granted" ? { type: "consent_accepted" } : null;
  }
  switch (route.name) {
    case "splash":
    case "welcome":
    case "signin":
    case "register":
    case "verify":
    case "forgot":
    case "device_limit":
    case "device_manage":
    case "device_list":
    case "session_expired":
    case "reconnect":
      return { type: "signed_in", consentRequired: false };
    default:
      return null;
  }
}

export type BackDecision =
  | { handled: false }
  | { handled: true; event?: NavEvent };

/**
 * Android hardware back per surface. `handled: false` lets the system
 * background/exit the app; `handled: true` consumes the event, optionally
 * dispatching a navigation event. The consent gate is consumed (never
 * bypassed, never exited); non-home tabs return Home; every auth, verify,
 * device and course-detail surface follows its visible back destination.
 */
export function backDecision(state: NavState): BackDecision {
  const route = state.route;
  switch (route.name) {
    case "signin":
    case "register":
      return { handled: true, event: { type: "go", to: { name: "welcome" } } };
    case "verify":
      return { handled: true, event: { type: "go", to: { name: "register" } } };
    case "forgot":
    case "device_limit":
    case "device_list":
      return { handled: true, event: { type: "go", to: { name: "signin" } } };
    case "device_manage":
      return { handled: true, event: { type: "device_done" } };
    case "session_expired":
      return { handled: true, event: { type: "session_expired_sign_in" } };
    case "course_detail":
      return { handled: true, event: { type: "close_course" } };
    case "shell":
      return route.tab === "home"
        ? { handled: false }
        : { handled: true, event: { type: "select_tab", tab: "home" } };
    case "consent_gate":
      return { handled: true };
    case "splash":
    case "welcome":
    case "reconnect":
    case "essential_update":
    case "maintenance":
      return { handled: false };
    default:
      return { handled: false };
  }
}
