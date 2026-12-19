// @vitest-environment jsdom
import { afterEach, describe, expect, test } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { UiProvider } from "./UiProvider";
import { Sheet } from "./Sheet";
import { AppText } from "./AppText";

afterEach(() => cleanup());

describe("Sheet modal direction", () => {
  test("the modal surface carries RTL direction under Arabic", () => {
    render(
      <UiProvider locale="ar" mode="light">
        <Sheet visible title={"تحديث"} testID="sheet-surface">
          <AppText role="body">{"نص"}</AppText>
        </Sheet>
      </UiProvider>,
    );
    const surface = screen.getByTestId("sheet-surface");
    expect(surface.style.direction).toBe("rtl");
  });

  test("the modal surface carries LTR direction under English", () => {
    render(
      <UiProvider locale="en" mode="light">
        <Sheet visible title={"Update"} testID="sheet-surface">
          <AppText role="body">{"Body"}</AppText>
        </Sheet>
      </UiProvider>,
    );
    expect(screen.getByTestId("sheet-surface").style.direction).toBe("ltr");
  });
});
