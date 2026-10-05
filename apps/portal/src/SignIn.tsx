// Email one-time code sign-in (plan §16; P0-02 research section 5). No magic links: corporate
// mail scanners click them. Temporary exception until custom SMTP brings codes back (P1-13): the
// hosted default email has only a link, so its address can be pasted instead of a code, and it is
// accepted only for the email typed here (link-sign-in.ts). Accounts are created by our team.
import { formatNumber, type Locale } from "@alahillah/i18n";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "use-intl";
import { signInWithLink, type LinkSignInResult } from "./link-sign-in";
import {
  isLinkInput,
  isUnknownEmail,
  otpErrorKey,
  parseSignInInput,
  type OtpErrorKey,
} from "./model";
import { createLinkCheckClient } from "./supabase";

const EMAIL_OTP = "email" as const;
/** Supabase sends at most one code per address every 60 seconds. */
const RESEND_COOLDOWN_MS = 60_000;

const field =
  "mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-base focus:border-sky-700 focus:ring-2 focus:ring-sky-700 focus:outline-none";
const primary =
  "rounded-md bg-sky-800 px-4 py-2 font-medium text-white hover:bg-sky-900 focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60";
const link =
  "text-sky-800 underline hover:text-sky-950 focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:outline-none disabled:text-neutral-500 disabled:no-underline";

export function SignIn({
  supabase,
  supabaseUrl,
  locale,
}: {
  supabase: SupabaseClient;
  supabaseUrl: string;
  locale: Locale;
}) {
  const t = useTranslations("portal");
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  // A key, not a sentence: the message follows a language switch.
  const [error, setError] = useState<OtpErrorKey | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (step !== "code") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);

  async function sendCode() {
    setBusy(true);
    setError(null);
    const { error: sendError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false },
    });
    setBusy(false);
    // An unknown email gets the same next screen, so the form doesn't reveal who has an account.
    if (sendError && !isUnknownEmail(sendError)) {
      setError(otpErrorKey(sendError, "send"));
      return;
    }
    setStep("code");
    setNow(Date.now());
    setResendAt(Date.now() + RESEND_COOLDOWN_MS);
  }

  async function onSubmitEmail(event: FormEvent) {
    event.preventDefault();
    await sendCode();
  }

  async function onSubmitCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const input = parseSignInInput(code, supabaseUrl);
    if (!input) {
      setBusy(false);
      setError(isLinkInput(code) ? "linkInvalid" : "codeInvalid");
      return;
    }
    if (input.kind === "code") {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: input.token,
        type: EMAIL_OTP,
      });
      setBusy(false);
      if (verifyError) setError(otpErrorKey(verifyError, "verify"));
      // On success, onAuthStateChange in App swaps this screen for the services page.
      return;
    }
    const check = createLinkCheckClient();
    let result: LinkSignInResult | null = null;
    if (check) {
      try {
        result = await signInWithLink(check.auth, supabase.auth, input.tokenHash, email);
      } finally {
        // The throwaway client must not outlive the check (it would keep a session in memory).
        await check.auth.dispose();
      }
    }
    setBusy(false);
    if (!result) setError("verifyFailed");
    else if (result.kind === "other-account") setError("linkOtherEmail");
    else if (result.kind === "failed") setError(otpErrorKey(result.error, "verify"));
  }

  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  // Unit formatting handles Arabic number agreement (ثانيتان، 5 ثوانٍ، 45 ثانية).
  const waitText = formatNumber(wait, locale, {
    style: "unit",
    unit: "second",
    unitDisplay: "long",
  });

  return (
    <section aria-labelledby="sign-in-title" className="rounded-lg bg-white p-6 shadow-sm">
      <h2 id="sign-in-title" className="text-xl font-semibold">
        {t("signIn.title")}
      </h2>
      {step === "email" ? (
        <form className="mt-4 space-y-4" onSubmit={onSubmitEmail}>
          <p className="text-neutral-700">{t("signIn.intro")}</p>
          <label className="block">
            <span className="font-medium">{t("signIn.emailLabel")}</span>
            <input
              type="email"
              required
              autoComplete="email"
              dir="ltr"
              className={`${field} text-start`}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button type="submit" className={primary} disabled={busy}>
            {t("signIn.sendCode")}
          </button>
        </form>
      ) : (
        <form className="mt-4 space-y-4" onSubmit={onSubmitCode}>
          <p className="text-neutral-700">
            {t("signIn.codeSentTo")} <bdi className="font-medium">{email.trim()}</bdi>
          </p>
          <label className="block">
            <span className="font-medium">{t("signIn.codeLabel")}</span>
            <input
              type="text"
              required
              // Text while pasted links are accepted; back to "numeric" with codes (P1-13).
              inputMode="text"
              autoComplete="one-time-code"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              // The form just replaced the email step: keep keyboard and screen-reader users here.
              autoFocus
              dir="ltr"
              aria-describedby="code-hint"
              className={`${field} text-start`}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <p id="code-hint" className="text-sm text-neutral-600">
            {t("signIn.codeHint")}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <button type="submit" className={primary} disabled={busy}>
              {t("signIn.verifyCode")}
            </button>
            <button
              type="button"
              className={link}
              disabled={busy || wait > 0}
              onClick={() => void sendCode()}
            >
              {wait > 0 ? t("signIn.resendIn", { amount: waitText }) : t("signIn.resendCode")}
            </button>
            <button
              type="button"
              className={link}
              onClick={() => {
                setStep("email");
                setCode("");
                setError(null);
              }}
            >
              {t("signIn.useAnotherEmail")}
            </button>
          </div>
        </form>
      )}
      {error ? (
        <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-red-800">
          {t(`errors.${error}`)}
        </p>
      ) : null}
    </section>
  );
}
