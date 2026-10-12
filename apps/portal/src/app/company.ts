// The businesses this user can open. RLS decides the list: an owner or company staff member gets
// their memberships' companies; agency staff with a 2FA session (aal2) get every company. The
// portal never filters for security, only for display.
import type { DataClient, Json } from "@alahillah/data";
import { pickLocalized, type Locale, type Localized } from "@alahillah/i18n";
import { useQuery } from "@tanstack/react-query";
import { COMPANY_KEY, readStored, writeStored } from "./storage";

export type Company = { id: string; slug: string; name: Partial<Localized> };

function localizedOf(value: Json): Partial<Localized> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const name: Partial<Localized> = {};
  if (typeof value["en"] === "string") name.en = value["en"];
  if (typeof value["ar"] === "string") name.ar = value["ar"];
  return name;
}

/** A company's name in this language, or null when it has none (never the other language's). */
export function companyName(company: Company, locale: Locale): string | null {
  return pickLocalized(company.name, locale) ?? null;
}

export function useCompanies(client: DataClient, userId: string) {
  return useQuery({
    queryKey: [userId, "companies"],
    queryFn: async (): Promise<Company[]> => {
      const { data, error } = await client
        .from("companies")
        .select("id, slug, name")
        .order("slug")
        .limit(500);
      if (error) throw error;
      return data.map((row) => ({ id: row.id, slug: row.slug, name: localizedOf(row.name) }));
    },
  });
}

/** Whether this session is agency staff at aal2 (the only way RLS opens every company). */
export function useAgencyView(client: DataClient, userId: string) {
  return useQuery({
    queryKey: [userId, "agency-view"],
    queryFn: async (): Promise<boolean> => {
      const level = await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (level.error || level.data.currentLevel !== "aal2") return false;
      const { data, error } = await client
        .from("staff_profiles")
        .select("user_id")
        .eq("user_id", userId)
        .limit(1);
      if (error) throw error;
      return data.length > 0;
    },
  });
}

/**
 * A password-only staff session (aal1 with an authenticator to verify): RLS shows it no business
 * until the code step, so the portal sends it back there instead of saying "no business".
 */
export function useAwaitingStaffCode(client: DataClient, userId: string) {
  return useQuery({
    queryKey: [userId, "awaiting-staff-code"],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (error) throw error;
      return data.currentLevel === "aal1" && data.nextLevel === "aal2";
    },
  });
}

/** The company to show: the stored choice if it is still in the list, otherwise the first. */
export function chooseCompany(companies: Company[], stored: string | null): Company | null {
  return companies.find((company) => company.id === stored) ?? companies[0] ?? null;
}

export const storedCompanyId = () => readStored(COMPANY_KEY);
export const storeCompanyId = (id: string) => writeStored(COMPANY_KEY, id);
