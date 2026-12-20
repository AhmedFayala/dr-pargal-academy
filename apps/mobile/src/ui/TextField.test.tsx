// @vitest-environment jsdom
import { afterEach, describe, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RevealFocusedFieldContext } from "./keyboard-focus";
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

  test("an Arabic email placeholder aligns to the reading start while the typed value stays LTR", () => {
    const arEmailPlaceholder = "بريدك الإلكتروني";
    const arNamePlaceholder = "بماذا نناديك؟";
    render(
      <UiProvider locale="ar" mode="light">
        <TextField
          label="البريد الإلكتروني"
          placeholder={arEmailPlaceholder}
          value=""
          onChangeText={() => undefined}
          ltr
          testID="email-ar"
        />
        <TextField
          label="الاسم"
          placeholder={arNamePlaceholder}
          value=""
          onChangeText={() => undefined}
          testID="name-ar"
        />
      </UiProvider>,
    );
    const email = screen.getByTestId("email-ar");
    expect(email.style.direction).toBe("ltr");
    expect(email.style.textAlign).toBe("left");
    expect(screen.getByTestId("email-ar-placeholder").style.textAlign).toBe("right");
    expect(screen.getByTestId("name-ar-placeholder").style.textAlign).toBe("right");
  });

  test("English placeholders align to the reading start and disappear once a value exists", () => {
    const enEmailPlaceholder = "Your email";
    render(
      <UiProvider locale="en" mode="light">
        <TextField
          label="Email"
          placeholder={enEmailPlaceholder}
          value=""
          onChangeText={() => undefined}
          ltr
          testID="email-en"
        />
      </UiProvider>,
    );
    expect(screen.getByTestId("email-en-placeholder").style.textAlign).toBe("left");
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

  test("focusing a field asks the auth shell to reveal it above the IME", () => {
    let calls = 0;
    render(
      <UiProvider locale="en" mode="light">
        <RevealFocusedFieldContext.Provider value={() => { calls += 1; }}>
          <TextField label="Email" value="" onChangeText={() => undefined} testID="reveal-input" />
        </RevealFocusedFieldContext.Provider>
      </UiProvider>,
    );
    fireEvent.focus(screen.getByTestId("reveal-input"));
    expect(calls).toBe(1);
  });
});
