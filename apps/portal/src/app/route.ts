// The portal's routes (P1-14; docs/research/2026-10-12-P1-14-routing-and-data.md section 1): a
// handful of screens, so a small History API router instead of a library. Every URL is parsed into
// a Route here, and anything unknown or malformed falls back to the requests list. The company is
// not in the URL: it comes from the signed-in user's memberships (company.ts), and RLS decides.
import { z } from "zod";

export const REQUEST_FILTERS = ["new", "active", "done"] as const;
export type RequestFilterKey = (typeof REQUEST_FILTERS)[number];

export type Route =
  | { name: "requests"; filter: RequestFilterKey }
  | { name: "request"; id: string }
  | { name: "services" }
  | { name: "categories" }
  | { name: "staff" };

const requestId = z.uuid();
const filter = z.enum(REQUEST_FILTERS).catch("new");

export const HOME: Route = { name: "requests", filter: "new" };

/** The route for a path and query string, such as `/requests?filter=done`. */
export function parseRoute(pathname: string, search: string): Route {
  const parts = pathname.split("/").filter(Boolean);
  const params = new URLSearchParams(search);
  if (parts.length === 0) return HOME;
  if (parts[0] === "requests" && parts.length === 1) {
    return { name: "requests", filter: filter.parse(params.get("filter") ?? "new") };
  }
  if (parts[0] === "requests" && parts.length === 2) {
    const id = requestId.safeParse(parts[1]);
    return id.success ? { name: "request", id: id.data } : HOME;
  }
  if (parts.length === 1 && parts[0] === "services") return { name: "services" };
  if (parts.length === 1 && parts[0] === "categories") return { name: "categories" };
  if (parts.length === 1 && parts[0] === "staff") return { name: "staff" };
  return HOME;
}

/** The URL of a route (the inverse of parseRoute). */
export function routeHref(route: Route): string {
  switch (route.name) {
    case "requests":
      return route.filter === "new" ? "/requests" : `/requests?filter=${route.filter}`;
    case "request":
      return `/requests/${route.id}`;
    case "services":
      return "/services";
    case "categories":
      return "/categories";
    case "staff":
      return "/staff";
  }
}

/** The bottom tab a route belongs to (the staff sign-in has none). */
export function tabOf(route: Route): "requests" | "services" | "categories" | null {
  switch (route.name) {
    case "requests":
    case "request":
      return "requests";
    case "services":
      return "services";
    case "categories":
      return "categories";
    case "staff":
      return null;
  }
}
