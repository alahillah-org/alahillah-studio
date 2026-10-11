"use client";

// Shows studio screens only to agency staff with a two-factor session (aal2). This is for the
// interface: the server actions check the session themselves (lib/server/auth.ts).
import { Button } from "@alahillah/ui/components/button";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { studioSupabase } from "../lib/browser/supabase";

type StaffSession = { email: string; signOut: () => Promise<void> };

const StaffContext = createContext<StaffSession | null>(null);

export function useStaff(): StaffSession {
  const value = useContext(StaffContext);
  if (!value) throw new Error("useStaff() needs a <StaffGate> above it");
  return value;
}

type State =
  | { kind: "checking" }
  | { kind: "not-staff" }
  | { kind: "error"; message: string }
  | { kind: "ready"; email: string };

export function StaffGate({ children }: { children: ReactNode }) {
  const t = useTranslations("studio.auth");
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<State>({ kind: "checking" });

  useEffect(() => {
    let cancelled = false;
    const supabase = studioSupabase();
    const toSignIn = () => router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
    async function check() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return toSignIn();
      const level = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (level.data?.currentLevel !== "aal2") return toSignIn();
      const staff = await supabase
        .from("staff_profiles")
        .select("user_id")
        .eq("user_id", data.session.user.id)
        .maybeSingle();
      if (cancelled) return;
      // A failed check is an error, not "no access" (code review P1-07).
      if (staff.error) setState({ kind: "error", message: staff.error.message });
      else {
        setState(
          staff.data
            ? { kind: "ready", email: data.session.user.email ?? "" }
            : { kind: "not-staff" },
        );
      }
    }
    void check();
    // Signing out in another tab (or the session ending) returns here to the sign-in page.
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") toSignIn();
    });
    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, [pathname, router]);

  const signOut = async () => {
    await studioSupabase().auth.signOut();
    router.replace("/sign-in");
  };

  if (state.kind === "checking") {
    return (
      <p role="status" className="text-muted-foreground p-8">
        {t("checking")}
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <p role="alert" className="text-destructive p-8">
        {t("checkFailed")} {state.message}
      </p>
    );
  }
  if (state.kind === "not-staff") {
    return (
      <main className="mx-auto max-w-md space-y-4 p-8">
        <h1 className="text-xl font-semibold">{t("notStaffTitle")}</h1>
        <p>{t("notStaffBody")}</p>
        <Button onClick={() => void signOut()}>{t("signOut")}</Button>
      </main>
    );
  }
  return (
    <StaffContext.Provider value={{ email: state.email, signOut }}>
      {children}
    </StaffContext.Provider>
  );
}
