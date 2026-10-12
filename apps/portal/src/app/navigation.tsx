// The History API side of the router (route.ts holds the pure parsing). Links are real <a href>s,
// so opening in a new tab and the browser's back button work; a plain click navigates in place.
import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { parseRoute, routeHref, type Route } from "./route";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

const currentUrl = () => `${window.location.pathname}${window.location.search}`;

export function navigate(route: Route, options: { replace?: boolean } = {}) {
  const href = routeHref(route);
  if (href === currentUrl()) return;
  if (options.replace) window.history.replaceState(null, "", href);
  else window.history.pushState(null, "", href);
  // A new screen starts at the top; the browser restores the position itself on back/forward.
  window.scrollTo(0, 0);
  for (const listener of listeners) listener();
}

export function useRoute(): Route {
  const url = useSyncExternalStore(subscribe, currentUrl);
  const parsed = new URL(url, window.location.origin);
  return parseRoute(parsed.pathname, parsed.search);
}

export function Link({
  to,
  onClick,
  ...props
}: { to: Route } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    const plain =
      event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
    if (event.defaultPrevented || !plain) return;
    event.preventDefault();
    navigate(to);
  };
  return <a href={routeHref(to)} onClick={handleClick} {...props} />;
}
