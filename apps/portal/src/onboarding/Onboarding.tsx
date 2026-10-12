// First-login tour (P1-14): three short steps about the tabs, then "add to home screen" (Web Push
// on iPhone needs the installed app, P2-05). Shown once per browser; the account menu opens it
// again. Android Chrome offers its own install prompt (beforeinstallprompt), iOS has none, so
// iPhone owners get the Share → "Add to Home Screen" steps.
import { Button } from "@alahillah/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@alahillah/ui/components/dialog";
import { useState } from "react";
import { useTranslations } from "use-intl";

const STEPS = ["requests", "services", "website", "install"] as const;

/** Chrome's install prompt event (not in TypeScript's DOM types). */
type InstallPromptEvent = Event & { prompt: () => Promise<void> };

let deferredPrompt: InstallPromptEvent | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault(); // Offer it inside the tour instead of the browser's mini bar.
    deferredPrompt = event as InstallPromptEvent;
  });
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  ("standalone" in navigator && navigator.standalone === true);

/** Mount it only while the tour is open: each opening starts again at the first step. */
export function Onboarding({ onClose }: { onClose: () => void }) {
  const t = useTranslations("portal.onboarding");
  const [step, setStep] = useState(0);
  const [installed] = useState(isStandalone);

  const current = STEPS[step] ?? "requests";
  const last = step === STEPS.length - 1;

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <p className="text-muted-foreground text-sm">
            {t("step", { current: step + 1, total: STEPS.length })}
          </p>
          <DialogTitle>{step === 0 ? t("title") : t(`${current}Title`)}</DialogTitle>
          {current === "install" ? (
            <DialogDescription asChild>
              <div className="space-y-2">
                <p className="text-foreground font-medium">{t("installTitle")}</p>
                {installed ? (
                  <p>{t("installed")}</p>
                ) : (
                  <>
                    <p>{t("installIos")}</p>
                    <p>{t("installAndroid")}</p>
                  </>
                )}
              </div>
            </DialogDescription>
          ) : (
            <DialogDescription asChild>
              <div className="space-y-2">
                {step === 0 ? (
                  <p className="text-foreground font-medium">{t("requestsTitle")}</p>
                ) : null}
                <p>{t(`${current}Body`)}</p>
              </div>
            </DialogDescription>
          )}
        </DialogHeader>
        {current === "install" && !installed && deferredPrompt ? (
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => {
              const prompt = deferredPrompt;
              deferredPrompt = null;
              void prompt?.prompt();
            }}
          >
            {t("installButton")}
          </Button>
        ) : null}
        <DialogFooter className="gap-2">
          {step > 0 ? (
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => setStep(step - 1)}
            >
              {t("back")}
            </Button>
          ) : (
            <Button type="button" variant="ghost" className="h-11" onClick={onClose}>
              {t("skip")}
            </Button>
          )}
          <Button
            type="button"
            className="h-11"
            onClick={() => (last ? onClose() : setStep(step + 1))}
          >
            {last ? t("done") : t("next")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
