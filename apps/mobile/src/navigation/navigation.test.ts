import { describe, expect, test } from "vitest";
import {
  applyNav,
  backDecision,
  barVisible,
  consentResolvedEvent,
  initialNav,
  TABS,
  type NavRoute,
  type NavState,
} from "./navigation";

const state = (route: NavRoute): NavState => ({ route });

describe("navigation state", () => {
  test("tabs are the four destinations in logical order", () => {
    expect(TABS).toEqual(["home", "courses", "subscription", "account"]);
  });

  test("the bar appears only on the shell and is hidden by the keyboard", () => {
    expect(barVisible(state({ name: "shell", tab: "home" }), false)).toBe(true);
    expect(barVisible(state({ name: "shell", tab: "home" }), true)).toBe(false);
    const withoutBar: NavRoute[] = [
      { name: "splash" },
      { name: "welcome" },
      { name: "signin" },
      { name: "register" },
      { name: "verify", email: "a@b.c" },
      { name: "forgot" },
      { name: "consent_gate", textVersion: "v1", next: "shell" },
      { name: "device_limit", email: "a@b.c" },
      { name: "device_manage", email: "a@b.c" },
      { name: "course_detail", courseId: "c1", tab: "courses" },
      { name: "session_expired" },
      { name: "device_list" },
      { name: "essential_update" },
      { name: "maintenance" },
    ];
    for (const route of withoutBar) {
      expect(barVisible(state(route), false), route.name).toBe(false);
    }
  });

  test("gate resolution routes an active session to the shell and others to welcome", () => {
    expect(applyNav(initialNav, { type: "gate_ready" })).toEqual({
      route: { name: "welcome" },
    });
    expect(
      applyNav(initialNav, { type: "gate_ready", signedIn: true, consentRequired: false }),
    ).toEqual({ route: { name: "shell", tab: "home" } });
    expect(
      applyNav(initialNav, { type: "gate_ready", signedIn: true, consentRequired: true }),
    ).toEqual({ route: { name: "consent_gate", textVersion: "", next: "shell" } });
  });

  test("auth flow transitions follow the journey order", () => {
    let nav: NavState = { route: { name: "welcome" } };
    nav = applyNav(nav, { type: "go", to: { name: "signin" } });
    expect(nav.route).toEqual({ name: "signin" });
    nav = applyNav(nav, { type: "go", to: { name: "register" } });
    nav = applyNav(nav, { type: "registered", email: "a@b.c" });
    expect(nav.route).toEqual({ name: "verify", email: "a@b.c" });
    nav = applyNav(nav, { type: "signed_in", consentRequired: false });
    expect(nav.route).toEqual({ name: "shell", tab: "home" });
  });

  test("signing in with a consent gate lands on the gate and continues to the shell", () => {
    let nav: NavState = { route: { name: "signin" } };
    nav = applyNav(nav, { type: "signed_in", consentRequired: true, textVersion: "v2" });
    expect(nav.route).toEqual({ name: "consent_gate", textVersion: "v2", next: "shell" });
    nav = applyNav(nav, { type: "consent_accepted" });
    expect(nav.route).toEqual({ name: "shell", tab: "home" });
  });

  test("opening a course pushes detail without the bar and tab switches return to the shell", () => {
    let nav: NavState = { route: { name: "shell", tab: "courses" } };
    nav = applyNav(nav, { type: "open_course", courseId: "course-1" });
    expect(nav.route).toEqual({ name: "course_detail", courseId: "course-1", tab: "courses" });
    nav = applyNav(nav, { type: "close_course" });
    expect(nav.route).toEqual({ name: "shell", tab: "courses" });
    nav = applyNav(nav, { type: "select_tab", tab: "account" });
    expect(nav.route).toEqual({ name: "shell", tab: "account" });
  });

  test("device limit and management flow return to sign in", () => {
    let nav: NavState = { route: { name: "signin" } };
    nav = applyNav(nav, { type: "device_limit", email: "a@b.c" });
    expect(nav.route).toEqual({ name: "device_limit", email: "a@b.c" });
    nav = applyNav(nav, { type: "device_manage" });
    expect(nav.route).toEqual({ name: "device_manage", email: "a@b.c" });
    nav = applyNav(nav, { type: "device_done" });
    expect(nav.route).toEqual({ name: "signin" });
  });

  test("session expiry routes to the expired screen and back to sign in", () => {
    let nav: NavState = { route: { name: "shell", tab: "home" } };
    nav = applyNav(nav, { type: "session_expired" });
    expect(nav.route).toEqual({ name: "session_expired" });
    nav = applyNav(nav, { type: "session_expired_sign_in" });
    expect(nav.route).toEqual({ name: "signin" });
  });

  test("sign out and essential/maintenance gates leave the app shell", () => {
    expect(
      applyNav({ route: { name: "shell", tab: "account" } }, { type: "signed_out" }).route,
    ).toEqual({ name: "welcome" });
    expect(applyNav(initialNav, { type: "gate_blocked", screen: "maintenance" }).route).toEqual({
      name: "maintenance",
    });
    expect(applyNav(initialNav, { type: "gate_blocked", screen: "essential_update" }).route).toEqual({
      name: "essential_update",
    });
  });

  test("hardware back returns each non-root surface to its designed destination", () => {
    const go = (route: NavRoute): { name: string; tab?: string } => {
      const decision = backDecision(state(route));
      expect(decision.handled, route.name).toBe(true);
      const event = "event" in decision ? decision.event : undefined;
      if (event === undefined) return { name: "consumed" };
      return applyNav(state(route), event).route as { name: string; tab?: string };
    };

    expect(go({ name: "signin" })).toEqual({ name: "welcome" });
    expect(go({ name: "register" })).toEqual({ name: "welcome" });
    expect(go({ name: "verify", email: "a@b.c" })).toEqual({ name: "register" });
    expect(go({ name: "forgot" })).toEqual({ name: "signin" });
    expect(go({ name: "device_limit", email: "a@b.c" })).toEqual({ name: "signin" });
    expect(go({ name: "device_manage", email: "a@b.c" })).toEqual({ name: "signin" });
    expect(go({ name: "session_expired" })).toEqual({ name: "signin" });
    expect(go({ name: "course_detail", courseId: "c1", tab: "courses" })).toEqual({
      name: "shell",
      tab: "courses",
    });
    expect(go({ name: "shell", tab: "courses" })).toEqual({ name: "shell", tab: "home" });
    expect(go({ name: "shell", tab: "subscription" })).toEqual({ name: "shell", tab: "home" });
    expect(go({ name: "shell", tab: "account" })).toEqual({ name: "shell", tab: "home" });
  });

  test("hardware back is consumed on the consent gate and exits only at root surfaces", () => {
    const consent = backDecision(state({ name: "consent_gate", textVersion: "v2", next: "shell" }));
    expect(consent).toEqual({ handled: true });

    const rootRoutes: NavRoute[] = [
      { name: "splash" },
      { name: "welcome" },
      { name: "shell", tab: "home" },
      { name: "reconnect" },
      { name: "essential_update" },
      { name: "maintenance" },
    ];
    for (const route of rootRoutes) {
      expect(backDecision(state(route)), route.name).toEqual({ handled: false });
    }
  });

  test("consent_required re-gates the shell and the course detail route", () => {
    for (const route of [
      { name: "shell", tab: "home" } as const,
      { name: "course_detail", courseId: "c1", tab: "courses" } as const,
    ]) {
      expect(
        applyNav(state(route), { type: "consent_required", textVersion: "v3" }).route,
      ).toEqual({ name: "consent_gate", textVersion: "v3", next: "shell" });
    }
  });

  test("a resolved consent outcome lands a signed-in student on a navigable route", () => {
    const preEntry: NavRoute[] = [
      { name: "splash" },
      { name: "welcome" },
      { name: "signin" },
      { name: "register" },
      { name: "verify", email: "a@b.c" },
      { name: "forgot" },
      { name: "device_limit", email: "a@b.c" },
      { name: "device_manage", email: "a@b.c" },
      { name: "device_list" },
      { name: "session_expired" },
      { name: "reconnect" },
    ];
    for (const route of preEntry) {
      expect(consentResolvedEvent(route, "granted"), `${route.name} granted`).toEqual({
        type: "signed_in",
        consentRequired: false,
      });
      expect(consentResolvedEvent(route, "offline"), `${route.name} offline`).toEqual({
        type: "signed_in",
        consentRequired: false,
      });
    }

    const gate: NavRoute = { name: "consent_gate", textVersion: "v1", next: "shell" };
    expect(consentResolvedEvent(gate, "granted")).toEqual({ type: "consent_accepted" });
    expect(consentResolvedEvent(gate, "offline")).toBeNull();

    const stayRoutes: NavRoute[] = [
      { name: "shell", tab: "home" },
      { name: "course_detail", courseId: "c1", tab: "courses" },
      { name: "maintenance" },
      { name: "essential_update" },
    ];
    for (const route of stayRoutes) {
      expect(consentResolvedEvent(route, "granted"), `${route.name} granted`).toBeNull();
      expect(consentResolvedEvent(route, "offline"), `${route.name} offline`).toBeNull();
    }
  });
});
