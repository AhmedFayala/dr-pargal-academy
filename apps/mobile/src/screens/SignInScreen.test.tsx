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
  test("validates empty fields before calling the API", async () => {
    const onSubmit = vi.fn(async () => "ok" as const);
    renderSignIn(onSubmit);
    fireEvent.click(screen.getByTestId("signin-submit"));
    await waitFor(() =>
      expect(screen.getAllByText("Enter your email and password.").length).toBeGreaterThan(1),
    );
    expect(screen.getAllByText("Enter a valid email address.").length).toBeGreaterThan(0);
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
});
