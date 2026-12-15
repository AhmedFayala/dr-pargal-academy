import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type ReactNode,
} from "react";

/**
 * A history-API router small enough to audit. The dashboard has static section
 * paths, so there is no pattern matching, no loader and no nested outlet: the app
 * decides what to render from the pathname.
 */
export type RouterLocation = { path: string; search: string };

export type RouterValue = RouterLocation & {
  query: URLSearchParams;
  navigate(to: string, options?: { replace?: boolean }): void;
};

const RouterContext = createContext<RouterValue | null>(null);

function readLocation(): RouterLocation {
  return { path: window.location.pathname, search: window.location.search };
}

export function RouterProvider({ children }: { children: ReactNode }): ReactNode {
  const [location, setLocation] = useState<RouterLocation>(readLocation);

  useEffect(() => {
    const onPopState = (): void => setLocation(readLocation());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }): void => {
    const url = new URL(to, window.location.origin);
    const next = `${url.pathname}${url.search}`;
    if (options?.replace === true) window.history.replaceState(null, "", next);
    else window.history.pushState(null, "", next);
    setLocation({ path: url.pathname, search: url.search });
    window.scrollTo(0, 0);
  }, []);

  const value = useMemo<RouterValue>(
    () => ({
      path: location.path,
      search: location.search,
      query: new URLSearchParams(location.search),
      navigate,
    }),
    [location, navigate],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const value = useContext(RouterContext);
  if (value === null) throw new Error("router_used_outside_provider");
  return value;
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
  children: ReactNode;
};

/** An in-app link that still behaves like a link: modified clicks open a tab. */
export function Link({ to, children, onClick, ...rest }: LinkProps): ReactNode {
  const { navigate } = useRouter();
  return (
    <a
      {...rest}
      href={to}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}
