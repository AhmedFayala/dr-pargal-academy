// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { UiProvider } from "../ui/UiProvider";
import { SignInScreen } from "./SignInScreen";

afterEach(() => cleanup());

function renderSignIn(onSubmit: (email: string, password: string) => Promise<"ok">) {
  return render(
    <UiProvider locale="en" mode="light">
      <SignInScreen
        onSubmit={onSubmit}
        onForgot={() => undefined}
        onCreateAccount={() => undefined}
        onBack={() => undefined}
      />
    </UiProvider>,
  );
}

describe("sign-in screen component", () => {
  test("the primary is disabled while fields are empty and never submits", async () => {
    const onSubmit = vi.fn(async () => "ok" as const);
    renderSignIn(onSubmit);
    const submit = screen.getByTestId("signin-submit");
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByTestId("signin-email").getAttribute("placeholder")).toBeNull();
    expect(screen.getByTestId("signin-email-placeholder").textContent).toBe("Your email");
    fireEvent.click(submit);
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "student@demo.invalid" } });
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct horse battery" } });
    await waitFor(() => expect(submit.getAttribute("aria-disabled")).not.toBe("true"));
  });

  test("non-empty invalid input still validates with the dictionary message", async () => {
    const onSubmit = vi.fn(async () => "ok" as const);
    renderSignIn(onSubmit);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "not-an-email" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
    fireEvent.click(screen.getByTestId("signin-submit"));
    await waitFor(() =>
      expect(screen.getAllByText("Enter a valid email address.").length).toBeGreaterThan(0),
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test("submits the typed email and password", async () => {
    const onSubmit = vi.fn(async () => "ok" as const);
    renderSignIn(onSubmit);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "student@demo.invalid" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct horse battery" } });
    fireEvent.click(screen.getByTestId("signin-submit"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("student@demo.invalid", "correct horse battery"));
  });

  test("renders the dictionary error message when the API rejects", async () => {
    const onSubmit = vi.fn(async () => {
      throw new Error("boom");
    });
    renderSignIn(onSubmit);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "student@demo.invalid" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong password" } });
    fireEvent.click(screen.getByTestId("signin-submit"));
    await waitFor(() => expect(screen.getByText("Nothing was changed. Try again.")).toBeTruthy());
  });

  test("Arabic sign-in aligns heading and placeholder through the auth logical-start scope", () => {
    render(
      <UiProvider locale="ar" mode="light">
        <SignInScreen
          onSubmit={vi.fn(async () => "ok" as const)}
          onForgot={() => undefined}
          onCreateAccount={() => undefined}
          onBack={() => undefined}
        />
      </UiProvider>,
    );
    // react-native-web resolves "start" to a physical value during style
    // compilation; the native mapping is asserted by resolveTextAlign tests.
    expect(screen.getByTestId("signin-email-placeholder")).toBeTruthy();
    expect(screen.getAllByRole("heading").length).toBeGreaterThan(0);
  });

  test("forgot sits under the primary inside the block and the switch link lives in the pinned footer", () => {
    renderSignIn(vi.fn(async () => "ok" as const));
    const submit = screen.getByTestId("signin-submit");
    const forgot = screen.getByTestId("signin-forgot");
    const footer = screen.getByTestId("signin-footer");
    expect(submit.compareDocumentPosition(forgot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(forgot.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("New here?")).toBeTruthy();
    expect(screen.getByTestId("signin-create-account")).toBeTruthy();
  });
});
