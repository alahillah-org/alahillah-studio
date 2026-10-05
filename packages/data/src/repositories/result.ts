// Turns supabase-js results into values or DataErrors.
import { DataError, NotFoundError } from "../errors.ts";

type Result<T> = { data: T | null; error: { code?: string; message?: string } | null };

export function many<T>(operation: string, result: Result<T[]>): T[] {
  if (result.error) throw new DataError(operation, result.error);
  return result.data ?? [];
}

/** Exactly one row; none means it doesn't exist or RLS hides it (or refused the write). */
export function one<T>(operation: string, result: Result<T[]>): T {
  const rows = many(operation, result);
  const [row] = rows;
  if (row === undefined) throw new NotFoundError(operation);
  return row;
}

export function value<T>(operation: string, result: Result<T>): T {
  if (result.error) throw new DataError(operation, result.error);
  if (result.data === null) throw new DataError(operation, { message: "no result" });
  return result.data;
}
