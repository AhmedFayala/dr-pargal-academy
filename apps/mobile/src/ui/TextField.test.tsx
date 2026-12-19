// @vitest-environment jsdom
import { afterEach, describe, expect, test } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { UiProvider } from "./UiProvider";
import { PasswordField, TEXT_INPUT_MAX_FONT_SCALE, TextField } from "./TextField";

afterEach(() => cleanup());

describe("text input font-scale ceiling and bidi isolation", () => {
  test("text inputs use the same 1.3 font-scale ceiling as AppText", () => {
    expect(TEXT_INPUT_MAX_FONT_SCALE).toBe(1.3);
  });

  test("an Arabic email input is forced LTR while a native field follows RTL", () => {
    render(
      <UiProvider locale="ar" mode="light">
        <TextField
          label="البريد الإلكتروني"
          value=""
          onChangeText={() => undefined}
          ltr
          testID="email-input"
        />
        <TextField
          label="الاسم"
          value=""
          onChangeText={() => undefined}
          testID="name-input"
        />
      </UiProvider>,
    );
    const email = screen.getByTestId("email-input");
    expect(email.style.direction).toBe("ltr");
    expect(email.style.textAlign).toBe("left");
    const name = screen.getByTestId("name-input");
    expect(name.style.textAlign).toBe("right");
  });

  test("the password field is LTR and masked", () => {
    render(
      <UiProvider locale="ar" mode="dark">
        <PasswordField
          label="كلمة المرور"
          value="secret"
          onChangeText={() => undefined}
          testID="password-input"
        />
      </UiProvider>,
    );
    const password = screen.getByTestId("password-input") as HTMLInputElement;
    expect(password.style.direction).toBe("ltr");
    expect(password.style.textAlign).toBe("left");
    expect(password.type).toBe("password");
  });
});
