import { getSetting, setSetting } from "#aeslux-database";
import { type AdminLanguage } from "./admin-language";
import { isAdminLanguage } from "./languages";

export type ColorTheme = "light" | "dark";
export type ThemePreference = ColorTheme | "system";
export const themeCookie = "aeslux-site-theme";

export function pageTheme(browser: string | undefined, account?: unknown): ThemePreference | undefined {
  if (browser === "light" || browser === "dark" || browser === "system") return browser;
  if (account === "light" || account === "dark") return account;
}

function preferenceKey(admin: unknown, preference: "language" | "theme") {
  if (admin && typeof admin === "object" && "accountId" in admin && typeof admin.accountId === "string") {
    return `admin_${preference}:${admin.accountId}`;
  }
  if (admin) return `admin_${preference}:legacy`;
}

export async function preferredAdminLanguage(admin: unknown) {
  const key = preferenceKey(admin, "language");
  const saved = key ? await getSetting(key) : undefined;
  return isAdminLanguage(saved) ? saved : undefined;
}

export async function saveAdminLanguage(admin: unknown, language: AdminLanguage) {
  const key = preferenceKey(admin, "language");
  if (key) await setSetting(key, language);
}

export async function preferredAdminTheme(admin: unknown) {
  const key = preferenceKey(admin, "theme");
  const saved = key ? await getSetting(key) : undefined;
  if (saved === "light" || saved === "dark") return saved;
}

export async function saveAdminTheme(admin: unknown, theme: ColorTheme) {
  const key = preferenceKey(admin, "theme");
  if (key) await setSetting(key, theme);
}
