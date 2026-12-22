/**
 * Internationalization
 *
 * Uses the language the admin picked, then the browser's language if it is
 * supported, then English.
 */

import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import en from "../locales/en.json";
import si from "../locales/si.json";
import ta from "../locales/ta.json";

export const LANGUAGE_STORAGE_KEY = "app-language";

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "si", label: "සිංහල" },
  { code: "ta", label: "தமிழ்" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export const toLanguageCode = (language?: string): LanguageCode =>
  LANGUAGES.find(({ code }) => code === language)?.code ?? "en";

i18n.on("languageChanged", () => {
  if (typeof document === "undefined") return;
  document.documentElement.lang = toLanguageCode(i18n.resolvedLanguage);
  document.title = i18n.t("common.appName");
});

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      si: { translation: si },
      ta: { translation: ta },
    },
    fallbackLng: "en",
    supportedLngs: LANGUAGES.map(({ code }) => code),
    // Treat regional variants such as si-LK as their base language
    load: "languageOnly",
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      // Only an explicit choice is saved (see setLanguage), so that admins who
      // never picked a language keep following their browser
      caches: [],
    },
    // React already escapes values
    interpolation: { escapeValue: false },
  });

export const setLanguage = async (language: LanguageCode): Promise<void> => {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Storage is unavailable: the choice lasts until the page is reloaded
  }
  await i18n.changeLanguage(language);
};

export default i18n;
