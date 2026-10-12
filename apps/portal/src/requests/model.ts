// Pure logic of the Requests tab (plan §16, §20.4; ADR-0014): which statuses each filter shows,
// which status buttons a request offers, and how each history row reads. The database checks every
// transition again (set_request_status), so this only decides what the owner is offered.
import { nextStatuses, type RequestStatus, type RequestType, type Tables } from "@alahillah/data";
import type { RequestFilterKey } from "../app/route";

/** The row's type as a request type (the column is text; its check allows these two). */
export const requestTypeOf = (type: string): RequestType =>
  type === "quote" ? "quote" : "enquiry";

/** New / In progress / Done (the prompt's filters) as statuses. */
export const FILTER_STATUSES = {
  new: ["new"],
  active: ["contacted"],
  done: ["completed", "cancelled"],
} as const satisfies Record<RequestFilterKey, readonly RequestStatus[]>;

/** The filter a status belongs to, for "back to the list" after a change. */
export function filterOf(status: RequestStatus): RequestFilterKey {
  for (const [key, statuses] of Object.entries(FILTER_STATUSES) as [
    RequestFilterKey,
    readonly RequestStatus[],
  ][]) {
    if (statuses.includes(status)) return key;
  }
  return "new";
}

/** A status a request can move to (nothing moves back to New). */
export type ActionStatus = Exclude<RequestStatus, "new">;

/**
 * The status buttons for a request: its allowed next statuses from the module registry, with
 * "Cancelled" last so the main action comes first. Empty when the request is final.
 */
export function statusActions(type: RequestType, status: RequestStatus): ActionStatus[] {
  return nextStatuses(type, status)
    .filter((to): to is ActionStatus => to !== "new")
    .sort((a, b) => Number(a === "cancelled") - Number(b === "cancelled"));
}

export type RequestEvent = Pick<
  Tables<"request_events">,
  "id" | "actor_id" | "from_status" | "to_status" | "note" | "at"
>;

/** Who did it: the visitor's form (no actor), the signed-in user, or someone else on the account. */
export type EventActor = "website" | "you" | "team";

/** One history row: what happened, by whom. */
export type EventLine =
  | { kind: "received"; actor: EventActor }
  | { kind: "status"; to: RequestStatus; actor: EventActor; note: string | null }
  | { kind: "note"; actor: EventActor; note: string };

export const isRequestStatus = (value: string | null): value is RequestStatus =>
  value === "new" || value === "contacted" || value === "completed" || value === "cancelled";

export function eventLine(event: RequestEvent, userId: string): EventLine | null {
  const actor: EventActor =
    event.actor_id === null ? "website" : event.actor_id === userId ? "you" : "team";
  if (event.from_status === null && event.to_status === "new") return { kind: "received", actor };
  if (isRequestStatus(event.to_status)) {
    return { kind: "status", to: event.to_status, actor, note: event.note };
  }
  if (event.to_status === null && event.note !== null) {
    return { kind: "note", actor, note: event.note };
  }
  return null;
}
