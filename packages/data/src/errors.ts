// Errors from the repositories. They carry the database's error code (42501 permission or RLS,
// 22023 invalid input, 23503/23505/23514 constraints, P0002 not found) for the UI to turn into a
// message in the user's language. Never a key, a token or row data.

export class DataError extends Error {
  readonly code: string | null;

  constructor(operation: string, cause: { code?: string | null; message?: string | null }) {
    super(
      `${operation} failed${cause.code ? ` (${cause.code})` : ""}: ${cause.message ?? "unknown error"}`,
    );
    this.name = "DataError";
    this.code = cause.code ?? null;
  }
}

/** The row doesn't exist or row-level security hides it from this session (the two look alike). */
export class NotFoundError extends DataError {
  constructor(operation: string) {
    super(operation, { code: "P0002", message: "not found" });
    this.name = "NotFoundError";
  }
}
