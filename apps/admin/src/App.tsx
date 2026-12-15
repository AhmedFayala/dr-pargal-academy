import { useEffect, type ReactNode } from "react";
import { AppShell } from "./components/shell/AppShell";
import { sectionForPath } from "./components/shell/navigation";
import { Skeleton } from "./components/ui/Feedback";
import { useRouter, RouterProvider } from "./lib/router";
import { LocaleProvider, useLocale } from "./providers/LocaleProvider";
import { OverlayProvider } from "./providers/OverlayProvider";
import { SessionProvider, useSession } from "./providers/SessionProvider";
import { ThemeProvider } from "./providers/ThemeProvider";
import { ToastProvider } from "./providers/ToastProvider";
import { EnrolRoute } from "./routes/Enrol";
import { NotFoundRoute, SectionRoute } from "./routes/Sections";
import { SignInRoute } from "./routes/SignIn";

/**
 * The app is one providers tree and one routed page. `/signin` is outside the shell;
 * every other path needs an active session, and an anonymous visitor is sent to the
 * sign-in page with a replace so the back button cannot re-enter the shell.
 */
function Routed(): ReactNode {
  const { path, navigate } = useRouter();
  const { status } = useSession();
  const { t } = useLocale();
  const onSignIn = path === "/signin";
  const onEnrol = path === "/enrol";

  useEffect(() => {
    if (!onSignIn && !onEnrol && status === "anonymous") navigate("/signin", { replace: true });
  }, [onSignIn, onEnrol, status, navigate]);

  if (onEnrol) return <EnrolRoute />;
  if (onSignIn) return <SignInRoute />;
  if (status !== "active") {
    return (
      <div className="boot">
        <Skeleton variant="card" label={t("common.loading")} />
      </div>
    );
  }

  const section = sectionForPath(path);
  return (
    <AppShell currentId={section === null ? null : section.id}>
      {section === null ? <NotFoundRoute /> : <SectionRoute sectionId={section.id} path={path} />}
    </AppShell>
  );
}

export function App(): ReactNode {
  return (
    <RouterProvider>
      <ThemeProvider>
        <LocaleProvider>
          <OverlayProvider>
            <ToastProvider>
              <SessionProvider>
                <Routed />
              </SessionProvider>
            </ToastProvider>
          </OverlayProvider>
        </LocaleProvider>
      </ThemeProvider>
    </RouterProvider>
  );
}
