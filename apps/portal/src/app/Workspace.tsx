// The signed-in portal for one business: the company switcher's choice, the website status and the
// current tab. Everything below is keyed by the company, so switching business starts each screen
// afresh and never shows one company's rows under another's name.
import type { DataClient } from "@alahillah/data";
import type { Locale } from "@alahillah/i18n";
import { Button } from "@alahillah/ui/components/button";
import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { useTranslations } from "use-intl";
import { Onboarding } from "../onboarding/Onboarding";
import { RequestDetail } from "../requests/RequestDetail";
import { RequestsList } from "../requests/RequestsList";
import { SiteStatusBanner } from "../site/SiteStatusBanner";
import {
  chooseCompany,
  storeCompanyId,
  storedCompanyId,
  useAgencyView,
  useAwaitingStaffCode,
  useCompanies,
} from "./company";
import { Link } from "./navigation";
import type { Route } from "./route";
import { CompanySwitcher, useHelp } from "./Shell";
import { ONBOARDED_KEY, readStored, writeStored } from "./storage";

// The catalog editors (photo handling included) load when the owner first opens their tab.
const CatalogTab = lazy(() =>
  import("../catalog/CatalogTab").then((module) => ({ default: module.CatalogTab })),
);

export function Workspace({
  client,
  session,
  route,
  locale,
}: {
  client: DataClient;
  session: Session;
  route: Route;
  locale: Locale;
}) {
  const t = useTranslations("portal.company");
  const common = useTranslations("common");
  const userId = session.user.id;
  const queries = useQueryClient();
  const companies = useCompanies(client, userId);
  const agency = useAgencyView(client, userId);
  const awaitingCode = useAwaitingStaffCode(client, userId);
  const staff = useTranslations("portal.signIn");
  const [chosen, setChosen] = useState<string | null>(storedCompanyId);
  const [touring, setTouring] = useState(() => readStored(ONBOARDED_KEY) !== "1");
  const help = useHelp();

  if (companies.isPending) {
    return (
      <p role="status" className="text-muted-foreground">
        {common("loading")}
      </p>
    );
  }
  if (companies.isError) {
    return (
      <div role="alert" className="space-y-2">
        <p>{t("loadFailed")}</p>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          onClick={() => void companies.refetch()}
        >
          {t("retry")}
        </Button>
      </div>
    );
  }
  const company = chooseCompany(companies.data, chosen);
  if (!company) {
    return awaitingCode.data ? (
      <Link to={{ name: "staff" }} className="inline-flex min-h-11 items-center underline">
        {staff("staffLink")}
      </Link>
    ) : (
      <p role="alert">{t("noCompany")}</p>
    );
  }

  const switchTo = (id: string) => {
    // The previous business's rows leave memory before the next one's load.
    queries.removeQueries({ queryKey: [userId, company.id] });
    storeCompanyId(id);
    setChosen(id);
  };
  const finishTour = () => {
    writeStored(ONBOARDED_KEY, "1");
    setTouring(false);
    help.close();
  };

  return (
    <div key={company.id} className="space-y-4">
      {companies.data.length > 1 ? (
        <CompanySwitcher
          companies={companies.data}
          current={company}
          locale={locale}
          agencyView={agency.data === true}
          onChange={switchTo}
        />
      ) : null}
      <SiteStatusBanner client={client} userId={userId} companyId={company.id} locale={locale} />
      {route.name === "requests" ? (
        <RequestsList
          client={client}
          userId={userId}
          companyId={company.id}
          filter={route.filter}
          locale={locale}
        />
      ) : route.name === "request" ? (
        <RequestDetail
          client={client}
          userId={userId}
          company={company}
          companies={companies.data}
          onSwitchCompany={switchTo}
          requestId={route.id}
          locale={locale}
        />
      ) : route.name === "services" || route.name === "categories" ? (
        <Suspense
          fallback={
            <p role="status" className="text-muted-foreground">
              {common("loading")}
            </p>
          }
        >
          <CatalogTab client={client} userId={userId} companyId={company.id} tab={route.name} />
        </Suspense>
      ) : null}
      {touring || help.open ? <Onboarding onClose={finishTour} /> : null}
    </div>
  );
}
