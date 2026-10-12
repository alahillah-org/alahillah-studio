// Requests (plan §16, §20). Members and agency staff (aal2) read them, change their status through
// set_request_status (which validates the transition and records the event) and add notes. Nobody
// signed in creates or edits a request: website forms go through the api Worker (submit_request).
import type { DataClient } from "../client.ts";
import { type RequestStatus, type RequestType, requestNote, requestStatus } from "../schemas.ts";
import { trimText } from "../text.ts";
import { many, one, value } from "./result.ts";

export const REQUEST_COLUMNS =
  "id, company_id, site_id, type, number, status, is_test, locale, customer_name, phone, email, message, marketing_opt_in, consent_at, consent_text_version, created_at" as const;
export const REQUEST_EVENT_COLUMNS =
  "id, request_id, company_id, actor_id, from_status, to_status, note, at" as const;

export type RequestFilter = {
  status?: RequestStatus;
  /** Any of these statuses (the portal's "Done" is completed or cancelled). */
  statuses?: readonly RequestStatus[];
  type?: RequestType;
  /** Test submissions (demos, test mode). Shown by default; the portal can hide them. */
  includeTest?: boolean;
  limit?: number;
};

/** Newest first. */
export async function listRequests(
  client: DataClient,
  companyId: string,
  filter: RequestFilter = {},
) {
  let query = client.from("requests").select(REQUEST_COLUMNS).eq("company_id", companyId);
  if (filter.status !== undefined) query = query.eq("status", filter.status);
  if (filter.statuses !== undefined) {
    query = query.in(
      "status",
      filter.statuses.map((status) => requestStatus.parse(status)),
    );
  }
  if (filter.type !== undefined) query = query.eq("type", filter.type);
  if (filter.includeTest === false) query = query.eq("is_test", false);
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200);
  return many(
    "listRequests",
    await query.order("created_at", { ascending: false }).order("id").limit(limit),
  );
}

export async function getRequest(client: DataClient, id: string) {
  return one("getRequest", await client.from("requests").select(REQUEST_COLUMNS).eq("id", id));
}

/** The request's history, oldest first. */
export async function listRequestEvents(client: DataClient, requestId: string) {
  return many(
    "listRequestEvents",
    await client
      .from("request_events")
      .select(REQUEST_EVENT_COLUMNS)
      .eq("request_id", requestId)
      .order("at")
      .order("id"),
  );
}

/**
 * Moves a request along its transitions and records the event. Returns the event id. A blank note
 * (an empty text box) is no note, as in the database.
 */
export async function setRequestStatus(
  client: DataClient,
  requestId: string,
  toStatus: RequestStatus,
  note?: string,
) {
  const hasNote = note !== undefined && trimText(note) !== "";
  const args = {
    p_request_id: requestId,
    p_to_status: requestStatus.parse(toStatus),
    ...(hasNote ? { p_note: requestNote.parse(note) } : {}),
  };
  return value("setRequestStatus", await client.rpc("set_request_status", args));
}

/** A note on the request's history, as the signed-in user. */
export async function addRequestNote(
  client: DataClient,
  request: { id: string; company_id: string },
  note: string,
) {
  return one(
    "addRequestNote",
    await client
      .from("request_events")
      .insert({
        request_id: request.id,
        company_id: request.company_id,
        note: requestNote.parse(note),
      })
      .select(REQUEST_EVENT_COLUMNS),
  );
}

/** The transitions the database enforces (for checks; the UI can use nextStatuses()). */
export async function fetchRequestStatusTransitions(client: DataClient) {
  return value("fetchRequestStatusTransitions", await client.rpc("request_status_transitions"));
}
