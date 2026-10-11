"use client";

// Staff sign-in (P1-07): email and password, then TOTP. The first sign-in enrols an authenticator
// (QR code and secret); later sign-ins enter its code. Every studio screen needs the resulting aal2
// session (plan §23: password + 2FA).
import { Button } from "@alahillah/ui/components/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@alahillah/ui/components/field";
import { Input } from "@alahillah/ui/components/input";
import { useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { safeNext, studioSupabase } from "../../../lib/browser/supabase";

type Step =
  | { kind: "password" }
  | { kind: "enroll"; factorId: string; qrCode: string; secret: string }
  | { kind: "challenge"; factorId: string };

function SignInForm() {
  const t = useTranslations("studio.auth");
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [step, setStep] = useState<Step>({ kind: "password" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (
    event: FormEvent<HTMLFormElement>,
    action: (form: FormData) => Promise<void>,
  ) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await action(new FormData(event.currentTarget));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  /** After the password: enrol a first authenticator, or ask for the code of the existing one. */
  const secondFactor = async () => {
    const auth = studioSupabase().auth;
    const factors = await auth.mfa.listFactors();
    if (factors.error) throw factors.error;
    const verified = factors.data.totp[0];
    if (verified) {
      setStep({ kind: "challenge", factorId: verified.id });
      return;
    }
    // An enrolment left unfinished earlier would block a new one with the same name.
    for (const factor of factors.data.all.filter((f) => f.status === "unverified")) {
      await auth.mfa.unenroll({ factorId: factor.id });
    }
    const enrolled = await auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Al Ahillah Studio",
    });
    if (enrolled.error) throw enrolled.error;
    setStep({
      kind: "enroll",
      factorId: enrolled.data.id,
      qrCode: enrolled.data.totp.qr_code,
      secret: enrolled.data.totp.secret,
    });
  };

  const signIn = (form: FormData) => async () => {
    const { error: failed } = await studioSupabase().auth.signInWithPassword({
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    });
    if (failed) throw new Error(t("wrongPassword"));
    await secondFactor();
  };

  const verify = (factorId: string, form: FormData) => async () => {
    const code = String(form.get("code") ?? "").replace(/\s/g, "");
    const { error: failed } = await studioSupabase().auth.mfa.challengeAndVerify({
      factorId,
      code,
    });
    if (failed) throw new Error(t("wrongCode"));
    router.replace(next);
  };

  return (
    <main className="mx-auto max-w-sm space-y-6 px-6 py-16">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      {step.kind === "password" ? (
        <form
          key="password"
          onSubmit={(event) => void run(event, (form) => signIn(form)())}
          noValidate
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                dir="ltr"
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="password">{t("password")}</FieldLabel>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </Field>
            {error ? <FieldError>{error}</FieldError> : null}
            <Button type="submit" disabled={busy}>
              {t("continue")}
            </Button>
          </FieldGroup>
        </form>
      ) : (
        // A separate form (key): React must never reuse the password field as the code field.
        <form
          key="code"
          onSubmit={(event) => void run(event, (form) => verify(step.factorId, form)())}
          noValidate
        >
          <FieldGroup>
            {step.kind === "enroll" ? (
              <>
                <p>{t("enrollIntro")}</p>
                {/* Supabase returns the QR code as a data: URL (older versions: bare SVG markup). */}
                <img
                  src={
                    step.qrCode.startsWith("data:image/svg+xml")
                      ? step.qrCode
                      : `data:image/svg+xml;utf-8,${encodeURIComponent(step.qrCode)}`
                  }
                  alt={t("qrAlt")}
                  width={180}
                  height={180}
                  className="rounded border bg-white p-2"
                />
                <p className="text-muted-foreground text-sm">
                  {t("secretLabel")}{" "}
                  <code dir="ltr" data-testid="totp-secret" className="break-all">
                    {step.secret}
                  </code>
                </p>
              </>
            ) : (
              <p>{t("challengeIntro")}</p>
            )}
            <Field>
              <FieldLabel htmlFor="code">{t("code")}</FieldLabel>
              <Input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                dir="ltr"
                required
              />
            </Field>
            {error ? <FieldError>{error}</FieldError> : null}
            <Button type="submit" disabled={busy}>
              {t("verify")}
            </Button>
          </FieldGroup>
        </form>
      )}
    </main>
  );
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
