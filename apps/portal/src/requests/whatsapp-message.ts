// The prefilled WhatsApp text, in the language the visitor used on the website. The business's
// name in that language, or no name at all: never a slug or the other language's name in a
// message a customer reads. The reference stays intact in Arabic text (an LTR isolate).
import { pickLocalized, type Locale } from "@alahillah/i18n";
import type { Company } from "../app/company";
import { portalTranslator } from "../i18n";
import { isolateLtr } from "./contact";

export function whatsappMessage(
  visitorLocale: Locale,
  request: { customerName: string | null; reference: string },
  company: Company,
): string {
  const say = portalTranslator(visitorLocale);
  const reference = visitorLocale === "ar" ? isolateLtr(request.reference) : request.reference;
  const companyName = pickLocalized(company.name, visitorLocale);
  const name = request.customerName;
  if (companyName) {
    return name
      ? say("whatsappMessage", { name, company: companyName, reference })
      : say("whatsappMessageNoName", { company: companyName, reference });
  }
  return name
    ? say("whatsappMessageNoCompany", { name, reference })
    : say("whatsappMessageNoNameNoCompany", { reference });
}
