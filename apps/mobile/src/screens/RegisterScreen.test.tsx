// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { UiProvider } from "../ui/UiProvider";
import { RegisterScreen } from "./RegisterScreen";

const requirement = {
  type: "terms_privacy" as const,
  textVersion: "2026-12-19-v1",
  textSha256: "b".repeat(64),
  effectiveAt: "2026-12-19T00:00:00.000Z",
};

afterEach(() => cleanup());

function renderRegister(
  loadRequirements: () => Promise<(typeof requirement)[]>,
  onSubmit: (input: {
    email: string;
    password: string;
    name: string | undefined;
    requirement: typeof requirement;
  }) => Promise<void>,
) {
  return render(
    <UiProvider locale="en" mode="light">
      <RegisterScreen
        loadRequirements={loadRequirements}
        onSubmit={onSubmit}
        onBack={() => undefined}
        onSignIn={() => undefined}
      />
    </UiProvider>,
  );
}

function RegisterWithLoader({
  loadRequirements,
  onSubmit,
}: {
  loadRequirements: () => Promise<(typeof requirement)[]>;
  onSubmit: (input: {
    email: string;
    password: string;
    name: string | undefined;
    requirement: typeof requirement;
  }) => Promise<void>;
}) {
  return (
    <UiProvider locale="en" mode="light">
      <RegisterScreen
        loadRequirements={loadRequirements}
        onSubmit={onSubmit}
        onBack={() => undefined}
        onSignIn={() => undefined}
      />
    </UiProvider>
  );
}

describe("register screen component", () => {
  test("submits the form once with the loaded requirement and trimmed fields", async () => {
    const onSubmit = vi.fn(async () => undefined);
    renderRegister(async () => [requirement], onSubmit);
    await waitFor(() => expect(screen.getByTestId("register-email")).toBeTruthy());
    fireEvent.change(screen.getByTestId("register-name"), {
      target: { value: "  Ahmed Student  " },
    });
    fireEvent.change(screen.getByTestId("register-email"), {
      target: { value: " student@demo.invalid " },
    });
    fireEvent.change(screen.getByTestId("register-password"), {
      target: { value: "long-secure-pass-2026" },
    });
    fireEvent.click(screen.getByTestId("register-consent"));
    fireEvent.click(screen.getByTestId("register-submit"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      email: "student@demo.invalid",
      password: "long-secure-pass-2026",
      name: "Ahmed Student",
      requirement,
    });
  });

  test("refuses to submit without consent and enables honestly once required inputs are complete", async () => {
    const onSubmit = vi.fn(async () => undefined);
    renderRegister(async () => [requirement], onSubmit);
    await waitFor(() => expect(screen.getByTestId("register-submit")).toBeTruthy());
    const submit = screen.getByTestId("register-submit");
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(screen.getByTestId("register-email"), {
      target: { value: "student@demo.invalid" },
    });
    fireEvent.change(screen.getByTestId("register-password"), {
      target: { value: "long-secure-pass-2026" },
    });
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(submit);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByText("Accept the terms to continue.")).toBeNull();

    fireEvent.click(screen.getByTestId("register-consent"));
    expect(submit.getAttribute("aria-disabled")).not.toBe("true");
    fireEvent.click(submit);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  test("the raw terms version is removed from the student face and the agreement sits beside the checkbox", async () => {
    const onSubmit = vi.fn(async () => undefined);
    renderRegister(async () => [requirement], onSubmit);
    await waitFor(() => expect(screen.getByTestId("register-consent")).toBeTruthy());
    expect(screen.queryByText(/Terms version/i)).toBeNull();
    expect(screen.queryByText("2026-12-19-v1")).toBeNull();
    expect(screen.getByText("I agree to the Terms of Use and Privacy Policy.")).toBeTruthy();
    const checkbox = screen.getByTestId("register-consent");
    expect(checkbox.style.gap).toBe("8px");
    expect(checkbox.style.alignItems).toBe("flex-start");
  });

  test("shows the closed state when no requirement is published", async () => {
    const onSubmit = vi.fn(async () => undefined);
    renderRegister(async () => [], onSubmit);
    await waitFor(() => expect(screen.getByText("Registration is not open yet")).toBeTruthy());
    expect(screen.queryByTestId("register-submit")).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test("a parent re-render with a fresh loader identity keeps the typed form mounted and loads once", async () => {
    const onSubmit = vi.fn(async () => undefined);
    const firstLoader = vi.fn(async () => [requirement]);
    const view = render(
      <RegisterWithLoader loadRequirements={firstLoader} onSubmit={onSubmit} />,
    );
    await waitFor(() => expect(screen.getByTestId("register-email")).toBeTruthy());
    fireEvent.change(screen.getByTestId("register-email"), {
      target: { value: "student@demo.invalid" },
    });
    expect(firstLoader).toHaveBeenCalledTimes(1);

    const secondLoader = vi.fn(async () => [requirement]);
    view.rerender(<RegisterWithLoader loadRequirements={secondLoader} onSubmit={onSubmit} />);
    await Promise.resolve();
    expect(secondLoader).not.toHaveBeenCalled();
    expect((screen.getByTestId("register-email") as HTMLInputElement).value).toBe(
      "student@demo.invalid",
    );
    expect(firstLoader).toHaveBeenCalledTimes(1);
  });
});
