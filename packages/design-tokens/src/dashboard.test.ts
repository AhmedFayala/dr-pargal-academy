import { describe, expect, test } from "vitest";
import {
  COLOR_ROLES,
  dashboardCssVariables,
  dashboardTokens,
  invariantVariables,
  materialTokens,
  THEME_MODES,
  themeVariables,
  TOKENS_VERSION,
} from "./tokens.js";

type Rgb = [number, number, number];

function hex(value: string): Rgb {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (!match) throw new Error(`not a hex colour: ${value}`);
  const digits = match[1] as string;
  return [0, 2, 4].map((i) => Number.parseInt(digits.slice(i, i + 2), 16)) as Rgb;
}

function rgba(value: string): { rgb: Rgb; a: number } {
  const match =
    /^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/i.exec(
      value,
    );
  if (!match) throw new Error(`not an rgba colour: ${value}`);
  return {
    rgb: [Number(match[1]), Number(match[2]), Number(match[3])],
    a: Number(match[4]),
  };
}

function over(front: Rgb, back: Rgb, alpha: number): Rgb {
  return front.map(
    (channel, i) => alpha * channel + (1 - alpha) * (back[i] ?? 0),
  ) as Rgb;
}

function srgb(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(rgb: Rgb): number {
  return 0.2126 * srgb(rgb[0]) + 0.7152 * srgb(rgb[1]) + 0.0722 * srgb(rgb[2]);
}

function ratio(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

type Row = {
  mode: (typeof THEME_MODES)[number];
  kind: string;
  pair: string;
  ratio: number;
  minimum: number;
  pass: boolean;
};

const TEXT = 4.5;
const UI = 3;

function buildRows(): Row[] {
  const rows: Row[] = [];
  const add = (
    mode: Row["mode"],
    kind: string,
    fgName: string,
    bgName: string,
    fg: string,
    bg: string,
    minimum: number,
  ): void => {
    const value = ratio(hex(fg), hex(bg));
    rows.push({
      mode,
      kind,
      pair: `${fgName} on ${bgName}`,
      ratio: Number(value.toFixed(2)),
      minimum,
      pass: value >= minimum,
    });
  };
  const addComposite = (
    mode: Row["mode"],
    kind: string,
    fgName: string,
    bgName: string,
    fg: string,
    bg: Rgb,
    minimum: number,
  ): void => {
    const value = ratio(hex(fg), bg);
    rows.push({
      mode,
      kind,
      pair: `${fgName} on ${bgName}`,
      ratio: Number(value.toFixed(2)),
      minimum,
      pass: value >= minimum,
    });
  };

  for (const mode of THEME_MODES) {
    const t = dashboardTokens[mode];
    const solid: Record<string, string> = {
      bg: t.bg,
      surface: t.surface,
      "surface-raised": t["surface-raised"],
      tint: t.tint,
      "primary-soft": t["primary-soft"],
    };
    const textRoles: readonly (keyof typeof t)[] = [
      "text",
      "text-muted",
      "primary",
      "accent",
      "success",
      "warning",
      "danger",
    ];
    for (const [surface, colour] of Object.entries(solid)) {
      for (const role of textRoles) {
        add(mode, "text", role, surface, t[role], colour, TEXT);
      }
    }
    add(mode, "text", "primary-text", "primary", t["primary-text"], t.primary, TEXT);
    add(
      mode,
      "text",
      "primary-text",
      "primary-hover",
      t["primary-text"],
      t["primary-hover"],
      TEXT,
    );
    add(
      mode,
      "text",
      "primary-text",
      "primary-pressed",
      t["primary-text"],
      t["primary-pressed"],
      TEXT,
    );
    for (const role of ["success", "warning", "danger"] as const) {
      add(mode, "text", role, `${role}-soft`, t[role], t[`${role}-soft`], TEXT);
    }
    add(mode, "text", "on-brand", "brand-panel", t["on-brand"], t["brand-panel"], TEXT);
    add(
      mode,
      "text",
      "on-brand-muted",
      "brand-panel",
      t["on-brand-muted"],
      t["brand-panel"],
      TEXT,
    );

    for (const surface of ["bg", "surface", "surface-raised"] as const) {
      add(
        mode,
        "ui",
        "border-control",
        surface,
        t["border-control"],
        t[surface],
        UI,
      );
      add(mode, "ui", "focus", surface, t.focus, t[surface], UI);
    }
    add(mode, "ui", "chart-1", "surface", t["chart-1"], t.surface, UI);
    add(mode, "ui", "chart-2", "surface", t["chart-2"], t.surface, UI);
    add(
      mode,
      "ui",
      "focus-on-primary",
      "primary",
      t["focus-on-primary"],
      t.primary,
      UI,
    );
    add(mode, "ui", "primary", "track", t.primary, t.track, UI);

    const tint = hex(t.tint);
    const surface = hex(t.surface);
    const header = tint.map(
      (c, i) => 0.45 * c + 0.55 * (surface[i] ?? 0),
    ) as Rgb;
    for (const role of ["text", "text-muted"] as const) {
      addComposite(
        mode,
        "text",
        role,
        "table-header wash",
        t[role],
        header,
        TEXT,
      );
    }

    const base = hex(t.bg);
    const stops = {
      "ambient-1": rgba(materialTokens[mode]["ambient-1"]),
      "ambient-2": rgba(materialTokens[mode]["ambient-2"]),
    };
    for (const panelName of ["glass-panel", "glass-panel-strong"] as const) {
      const panel = rgba(materialTokens[mode][panelName]);
      for (const [stopName, stop] of Object.entries(stops)) {
        const back = over(stop.rgb, base, stop.a);
        const composite = over(panel.rgb, back, panel.a);
        for (const role of textRoles) {
          addComposite(
            mode,
            "glass-text",
            role,
            `${panelName} / ${stopName}`,
            t[role],
            composite,
            TEXT,
          );
        }
        for (const role of ["border-control", "focus"] as const) {
          addComposite(
            mode,
            "glass-ui",
            role,
            `${panelName} / ${stopName}`,
            t[role],
            composite,
            UI,
          );
        }
        const wash = over(hex(t.tint), composite, 0.8);
        for (const role of textRoles) {
          addComposite(
            mode,
            "glass-wash-text",
            role,
            `tint 80% over ${panelName} / ${stopName}`,
            t[role],
            wash,
            TEXT,
          );
        }
      }
    }

    const overlay = rgba(t.overlay);
    const modalPanel = rgba(materialTokens[mode]["glass-panel-strong"]);
    for (const [stopName, stop] of Object.entries(stops)) {
      const ambient = over(stop.rgb, base, stop.a);
      const scrimmed = over(overlay.rgb, ambient, overlay.a);
      const modal = over(modalPanel.rgb, scrimmed, modalPanel.a);
      for (const role of textRoles) {
        addComposite(
          mode,
          "modal-text",
          role,
          `modal over scrim / ${stopName}`,
          t[role],
          modal,
          TEXT,
        );
      }
      for (const role of ["border-control", "focus"] as const) {
        addComposite(
          mode,
          "modal-ui",
          role,
          `modal over scrim / ${stopName}`,
          t[role],
          modal,
          UI,
        );
      }
    }

    const scrim = rgba(t["video-scrim"]);
    for (const frame of ["#FFFFFF", "#000000"] as const) {
      const composite = over(scrim.rgb, hex(frame), scrim.a);
      addComposite(
        mode,
        "video-text",
        "white glyph",
        `video scrim over ${frame}`,
        "#FFFFFF",
        composite,
        TEXT,
      );
    }
  }

  return rows;
}

describe("D1 token layer", () => {
  test("the version and role count are the approved layer", () => {
    expect(TOKENS_VERSION).toBe("0.2.0");
    expect(COLOR_ROLES).toHaveLength(31);
  });

  test("both themes define every colour role", () => {
    for (const mode of THEME_MODES) {
      for (const role of COLOR_ROLES) {
        expect(dashboardTokens[mode][role], `${mode}.${role}`).toMatch(
          /^(#[0-9a-f]{6}|rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*\))$/i,
        );
      }
    }
  });

  test("115 root variables, 40 dark overrides, 75 invariant", () => {
    const light = dashboardCssVariables("light");
    const dark = themeVariables("dark");
    expect(Object.keys(light)).toHaveLength(115);
    expect(Object.keys(dark)).toHaveLength(40);
    expect(Object.keys(invariantVariables())).toHaveLength(75);
    for (const name of Object.keys(dark)) expect(light[name]).toBeDefined();
  });

  test("the legacy nine names map onto the approved palette", () => {
    expect(dashboardCssVariables("light")["--c-bg"]).toBe("#F7F4ED");
    expect(dashboardCssVariables("dark")["--c-primary"]).toBe("#63C9A8");
  });

  test("the 278-pair contrast matrix has zero failures", () => {
    const rows = buildRows();
    expect(rows).toHaveLength(278);
    expect(rows.filter((r) => r.mode === "light")).toHaveLength(139);
    expect(rows.filter((r) => r.mode === "dark")).toHaveLength(139);
    const failures = rows.filter((r) => !r.pass);
    expect(failures, JSON.stringify(failures, null, 2)).toEqual([]);
  });

  test("the known D1 pairs still measure at or above their published values", () => {
    const rows = buildRows();
    const find = (pair: string, mode: "light" | "dark"): Row => {
      const row = rows.find((r) => r.pair === pair && r.mode === mode);
      if (!row) throw new Error(`pair not found: ${pair} (${mode})`);
      return row;
    };
    expect(find("text on bg", "light").ratio).toBeGreaterThanOrEqual(15.98);
    expect(find("text on surface", "dark").ratio).toBeGreaterThanOrEqual(16.05);
    expect(find("primary-text on primary", "light").ratio).toBeGreaterThanOrEqual(
      8.22,
    );
    expect(find("border-control on surface", "dark").ratio).toBeGreaterThanOrEqual(
      5.04,
    );
    expect(find("focus-on-primary on primary", "light").ratio).toBeGreaterThanOrEqual(
      8.22,
    );
  });
});
