// Calls a studio server action with a fresh access token, and turns a lost session or a studio that
// stopped answering into an error the form shows (otherwise the form would stay "busy" forever).
import type { Result } from "../../app/(studio)/(app)/actions";
import { accessToken } from "./supabase";

export async function runAction<T>(
  call: (token: string) => Promise<Result<T>>,
): Promise<Result<T>> {
  let token: string;
  try {
    token = await accessToken();
  } catch (error) {
    console.warn("No studio session", error);
    return { ok: false, error: "Your session has ended. Sign in again." };
  }
  try {
    return await call(token);
  } catch (error) {
    console.error("Studio action failed to run", error);
    return { ok: false, error: "The studio didn't answer. Is it still running?" };
  }
}
