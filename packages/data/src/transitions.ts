// Request status transitions, from the module registry (plan §17, §20.4). The database holds the
// same table (private.request_status_transitions); test:db checks that both agree.
import { MODULES, type ModuleKey } from "@alahillah/modules";
import { REQUEST_STATUSES, type RequestStatus, type RequestType } from "./schemas.ts";

/** The module whose statuses each request type follows: the contact form and the quote form. */
export const REQUEST_TYPE_MODULE = {
  enquiry: "display",
  quote: "quotes",
} as const satisfies Record<RequestType, ModuleKey>;

const isRequestStatus = (status: string): status is RequestStatus =>
  (REQUEST_STATUSES as readonly string[]).includes(status);

/** Every allowed (type, from, to), sorted like request_status_transitions() returns them. */
export function requestTransitions(): {
  type: RequestType;
  from: RequestStatus;
  to: RequestStatus;
}[] {
  const rows: { type: RequestType; from: RequestStatus; to: RequestStatus }[] = [];
  for (const [type, module] of Object.entries(REQUEST_TYPE_MODULE) as [RequestType, ModuleKey][]) {
    for (const [from, targets] of Object.entries(MODULES[module].transitions)) {
      for (const to of targets ?? []) {
        if (!isRequestStatus(from) || !isRequestStatus(to)) {
          throw new Error(`Module ${module}: status ${from} -> ${to} is not a request status`);
        }
        rows.push({ type, from, to });
      }
    }
  }
  return rows.sort((a, b) =>
    `${a.type} ${a.from} ${a.to}`.localeCompare(`${b.type} ${b.from} ${b.to}`, "en"),
  );
}

/** The statuses a request of this type can move to next (empty when it is final). */
export function nextStatuses(type: RequestType, status: RequestStatus): RequestStatus[] {
  return requestTransitions()
    .filter((row) => row.type === type && row.from === status)
    .map((row) => row.to);
}
