import { useState, type ReactNode } from "react";
import { useLocale } from "../../providers/LocaleProvider";
import { useOverlayOpen } from "../../providers/OverlayProvider";
import { Drawer } from "../ui/Modal";
import { BottomBar } from "./BottomBar";
import { MoreSheet } from "./MoreSheet";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import type { SectionId } from "./navigation";

/**
 * AppShell (#1): `sidebar | main` at 1024 px and above, top bar sticky within main,
 * one content container for header, page and footer (D1 §6.1). Below 1024 px the
 * sidebar becomes a drawer; below 768 px the drawer gives way to the bottom bar plus
 * the More sheet (R-1).
 *
 * `shell--overlay` is the §5.3 rule made mechanical: while any modal, drawer or sheet
 * is open the sidebar's blur is dropped, so the overlay is the second blurred surface
 * and never a third.
 */
export function AppShell({
  currentId,
  children,
}: {
  currentId: SectionId | null;
  children: ReactNode;
}): ReactNode {
  const { t } = useLocale();
  const overlayOpen = useOverlayOpen();
  const [navOpen, setNavOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <>
      <a className="skip-link" href="#main">
        {t("shell.skipToContent")}
      </a>
      <div className={["shell", overlayOpen ? "shell--overlay" : null].filter(Boolean).join(" ")}>
        <div className="shell__aside">
          <Sidebar currentId={currentId} />
        </div>
        <div className="shell__main">
          <TopBar onOpenNav={() => setNavOpen(true)} />
          <main className="page" id="main" tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>

      <BottomBar
        currentId={currentId}
        moreOpen={moreOpen}
        onOpenMore={() => setMoreOpen(true)}
      />
      <MoreSheet open={moreOpen} currentId={currentId} onClose={() => setMoreOpen(false)} />

      <Drawer
        open={navOpen}
        title={t("shell.mainNavigation")}
        onClose={() => setNavOpen(false)}
        side="start"
      >
        <Sidebar variant="drawer" currentId={currentId} onSelect={() => setNavOpen(false)} />
      </Drawer>
    </>
  );
}
