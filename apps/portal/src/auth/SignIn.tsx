// Owner sign-in: email → one-time code → session (plan §16). Codes only, never magic links. Our
// team creates the accounts (shouldCreateUser: false), and an unknown email gets the same next
// screen as a known one, so the form doesn't reveal who has an account.
import type { DataClient } from "@alahillah/data";
import { formatNumber, type Locale } from "@alahillah/i18n";
import { Button } from "@alahillah/ui/components/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@alahillah/ui/components/field";
import { Input } from "@alahillah/ui/components/input";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "use-intl";
import { Link } from "../app/navigation";
import { isUnknownEmail, otpErrorKey, parseCode, type OtpErrorKey } from "./otp";

/** Supabase sends at most one code per address every 60 seconds (hosted default). */
const RESEND_COOLDOWN_MS = 60_000;

export function SignIn({ client, locale }: { client: DataClient; locale: Locale }) {
  const t = useTranslations("portal");
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  // A key, not a sentence: the message follows a language switch.
  const [error, setError] = useState<OtpErrorKey | null>(null);
  const [resent, setResent] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (step !== "code") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);

  async function sendCode(again: boolean) {
    setBusy(true);
    setError(null);
    setResent(false);
    const { error: sendError } = await client.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false },
    });
    setBusy(false);
    // "Sent too recently" only happens for a real account: show the code screen (with its
    // cooldown) like for any other address, so the form never tells who has an account.
    if (
      sendError &&
      !isUnknownEmail(sendError) &&
      sendError.code !== "over_email_send_rate_limit"
    ) {
      setError(otpErrorKey(sendError, "send"));
      return;
    }
    setStep("code");
    setResent(again && !sendError);
    setNow(Date.now());
    setResendAt(Date.now() + RESEND_COOLDOWN_MS);
  }

  async function onSubmitCode(event: FormEvent) {
    event.preventDefault();
    const token = parseCode(code);
    if (!token) {
      setError("codeFormat");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: verifyError } = await client.auth.verifyOtp({
      email: email.trim(),
      token,
      type: "email",
    });
    setBusy(false);
    // On success the session listener in App swaps this screen for the portal.
    if (verifyError) setError(otpErrorKey(verifyError, "verify"));
  }

  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  // Unit formatting handles Arabic number agreement (ثانيتان، 5 ثوانٍ، 45 ثانية).
  const waitText = formatNumber(wait, locale, {
    style: "unit",
    unit: "second",
    unitDisplay: "long",
  });

  return (
    <section aria-labelledby="sign-in-title" className="bg-card rounded-xl border p-5 shadow-sm">
      <h1 id="sign-in-title" className="text-xl font-semibold">
        {t("signIn.title")}
      </h1>
      {step === "email" ? (
        <form
          key="email"
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void sendCode(false);
          }}
        >
          <FieldGroup>
            <p className="text-muted-foreground">{t("signIn.intro")}</p>
            <Field>
              <FieldLabel htmlFor="email">{t("signIn.emailLabel")}</FieldLabel>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                dir="ltr"
                className="h-11 text-start text-base"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Button type="submit" size="lg" className="h-11 text-base" disabled={busy}>
              {busy ? t("signIn.sending") : t("signIn.sendCode")}
            </Button>
          </FieldGroup>
        </form>
      ) : (
        // A separate form (key): React must never reuse the email field as the code field.
        <form key="code" className="mt-4" onSubmit={(event) => void onSubmitCode(event)}>
          <FieldGroup>
            <p className="text-muted-foreground">
              {t("signIn.codeSentTo")}{" "}
              <bdi dir="ltr" className="text-foreground font-medium">
                {email.trim()}
              </bdi>
            </p>
            <Field>
              <FieldLabel htmlFor="code">{t("signIn.codeLabel")}</FieldLabel>
              <Input
                id="code"
                type="text"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                // The form just replaced the email step: keep keyboard and screen-reader users here.
                autoFocus
                dir="ltr"
                maxLength={14}
                aria-describedby="code-hint"
                className="h-11 text-start font-mono text-lg"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <FieldDescription id="code-hint">{t("signIn.codeHint")}</FieldDescription>
            </Field>
            <Button type="submit" size="lg" className="h-11 text-base" disabled={busy}>
              {busy ? t("signIn.verifying") : t("signIn.verifyCode")}
            </Button>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button
                type="button"
                variant="link"
                className="h-11 px-0"
                disabled={busy || wait > 0}
                onClick={() => void sendCode(true)}
              >
                {wait > 0 ? t("signIn.resendIn", { amount: waitText }) : t("signIn.resendCode")}
              </Button>
              <Button
                type="button"
                variant="link"
                className="h-11 px-0"
                onClick={() => {
                  setStep("email");
                  setCode("");
                  setError(null);
                  setResent(false);
                }}
              >
                {t("signIn.useAnotherEmail")}
              </Button>
            </div>
            {resent ? (
              <p role="status" className="text-sm">
                {t("signIn.codeResent")}
              </p>
            ) : null}
          </FieldGroup>
        </form>
      )}
      {error ? (
        <p role="alert" className="bg-destructive/10 text-destructive mt-4 rounded-md px-3 py-2">
          {t(`errors.${error}`)}
        </p>
      ) : null}
      <p className="mt-6 border-t pt-4 text-sm">
        <Link
          to={{ name: "staff" }}
          className="text-muted-foreground inline-flex min-h-11 items-center underline underline-offset-4"
        >
          {t("signIn.staffLink")}
        </Link>
      </p>
    </section>
  );
}
