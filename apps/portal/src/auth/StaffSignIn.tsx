// Agency staff sign-in, for supporting a business (plan §16): the studio's staff flow (P1-07),
// password then the authenticator code, which makes the session aal2. Only at aal2 does RLS open
// every company to staff. Enrolling an authenticator stays in the studio: here a staff account
// without one is sent there first.
import type { DataClient } from "@alahillah/data";
import { Button } from "@alahillah/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@alahillah/ui/components/field";
import { Input } from "@alahillah/ui/components/input";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "use-intl";
import { HOME } from "../app/route";
import { Link, navigate } from "../app/navigation";
import { normalizeCode } from "./otp";

type Problem = "wrongPassword" | "wrongCode" | "noFactor" | "notStaff" | "network";

export function StaffSignIn({ client }: { client: DataClient }) {
  const t = useTranslations("portal.staff");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  // A password-only (aal1) staff session left by a reload or an earlier visit: continue at the
  // code step instead of asking for the password again.
  useEffect(() => {
    let active = true;
    void client.auth.mfa
      .getAuthenticatorAssuranceLevel()
      .then(async ({ data }) => {
        if (!active || data?.currentLevel !== "aal1" || data.nextLevel !== "aal2") return;
        const factors = await client.auth.mfa.listFactors();
        const verified = factors.data?.totp[0];
        if (active && verified) setFactorId(verified.id);
      })
      // Not resumable (offline, storage blocked): the password step is shown, as on a first visit.
      .catch((error: unknown) => console.warn("Could not check the staff session", error));
    return () => {
      active = false;
    };
  }, [client]);

  async function run(event: FormEvent<HTMLFormElement>, action: (form: FormData) => Promise<void>) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      await action(new FormData(event.currentTarget));
    } catch (error) {
      // supabase-js reports API errors as results; a throw is the network or the browser.
      console.error("Staff sign-in failed", error);
      setProblem("network");
    } finally {
      setBusy(false);
    }
  }

  // While the route is /staff the App keeps this screen, even with the aal1 session the password
  // step creates; the verified code makes it aal2 and opens the portal.
  async function password(form: FormData) {
    const signedIn = await client.auth.signInWithPassword({
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    });
    if (signedIn.error) {
      const offline = signedIn.error.status === undefined || signedIn.error.status === 0;
      return setProblem(offline ? "network" : "wrongPassword");
    }
    const staff = await client
      .from("staff_profiles")
      .select("user_id")
      .eq("user_id", signedIn.data.user.id);
    if (staff.error || staff.data.length === 0) {
      await client.auth.signOut({ scope: "local" });
      return setProblem("notStaff");
    }
    const factors = await client.auth.mfa.listFactors();
    const verified = factors.data?.totp[0];
    if (factors.error || !verified) {
      await client.auth.signOut({ scope: "local" });
      return setProblem("noFactor");
    }
    setFactorId(verified.id);
  }

  async function code(id: string, form: FormData) {
    const verified = await client.auth.mfa.challengeAndVerify({
      factorId: id,
      code: normalizeCode(String(form.get("code") ?? "")),
    });
    if (verified.error) return setProblem("wrongCode");
    navigate(HOME, { replace: true });
  }

  return (
    <section aria-labelledby="staff-title" className="bg-card rounded-xl border p-5 shadow-sm">
      <h1 id="staff-title" className="text-xl font-semibold">
        {t("title")}
      </h1>
      <p className="text-muted-foreground mt-2">{t("intro")}</p>
      {factorId === null ? (
        <form key="password" className="mt-4" onSubmit={(e) => void run(e, password)}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="staff-email">{t("email")}</FieldLabel>
              <Input
                id="staff-email"
                name="email"
                type="email"
                autoComplete="username"
                dir="ltr"
                className="h-11 text-start text-base"
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="staff-password">{t("password")}</FieldLabel>
              <Input
                id="staff-password"
                name="password"
                type="password"
                autoComplete="current-password"
                dir="ltr"
                className="h-11 text-start text-base"
                required
              />
            </Field>
            <Button type="submit" size="lg" className="h-11 text-base" disabled={busy}>
              {t("continue")}
            </Button>
          </FieldGroup>
        </form>
      ) : (
        <form key="code" className="mt-4" onSubmit={(e) => void run(e, (f) => code(factorId, f))}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="staff-code">{t("code")}</FieldLabel>
              <Input
                id="staff-code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                dir="ltr"
                className="h-11 text-start font-mono text-lg"
                required
              />
            </Field>
            <Button type="submit" size="lg" className="h-11 text-base" disabled={busy}>
              {t("verify")}
            </Button>
          </FieldGroup>
        </form>
      )}
      {problem ? (
        <p role="alert" className="bg-destructive/10 text-destructive mt-4 rounded-md px-3 py-2">
          {t(problem)}
        </p>
      ) : null}
      <p className="mt-6 border-t pt-4 text-sm">
        <Link
          to={{ name: "requests", filter: "new" }}
          className="inline-flex min-h-11 items-center underline underline-offset-4"
          // Leaving after the password step must not leave a password-only session behind.
          onClick={() => {
            if (factorId !== null) void client.auth.signOut({ scope: "local" });
          }}
        >
          {t("back")}
        </Link>
      </p>
    </section>
  );
}
