// Copyright (c) 2025 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLocales } from "expo-localization";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { LANGUAGE_KEY } from "@/constants/Constants";
import en from "@/locales/en.json";

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "si", label: "සිංහල" },
  { code: "ta", label: "தமிழ்" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
] as const;

const DEFAULT_LANGUAGE: LanguageCode = "en";

// English is always loaded as the fallback; the others only when selected
const LAZY_BUNDLES: Partial<Record<LanguageCode, () => object>> = {
  si: () => require("@/locales/si.json"),
  ta: () => require("@/locales/ta.json"),
};

const isLanguageCode = (value?: string | null): value is LanguageCode =>
  LANGUAGES.some(({ code }) => code === value);

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  // React Native renders plain text, so values need no HTML escaping
  interpolation: { escapeValue: false },
});

export const getLanguage = (): LanguageCode =>
  isLanguageCode(i18n.language) ? i18n.language : DEFAULT_LANGUAGE;

/** Short month name, as device locale data for Sinhala is unreliable. */
export const getMonthName = (date: Date): string =>
  i18n.t(`months.${MONTHS[date.getMonth()]}`);

/** The first supported language in the device settings, otherwise English. */
export const getDeviceLanguage = (): LanguageCode =>
  getLocales()
    .map(({ languageCode }) => languageCode)
    .find(isLanguageCode) ?? DEFAULT_LANGUAGE;

const applyLanguage = async (language: LanguageCode): Promise<void> => {
  const loadBundle = LAZY_BUNDLES[language];
  if (loadBundle && !i18n.hasResourceBundle(language, "translation")) {
    i18n.addResourceBundle(language, "translation", loadBundle());
  }
  await i18n.changeLanguage(language);
};

/** Applies the user's choice and saves it for the next launch. */
export const setLanguage = async (language: LanguageCode): Promise<void> => {
  await applyLanguage(language);
  try {
    await AsyncStorage.setItem(LANGUAGE_KEY, language);
  } catch (error) {
    console.error("Failed to save the language:", error);
  }
};

/**
 * Applies the saved language, or the device language if none was chosen yet.
 *
 * @returns whether the user has already chosen a language
 */
export const restoreLanguage = async (): Promise<boolean> => {
  let saved: string | null = null;
  try {
    saved = await AsyncStorage.getItem(LANGUAGE_KEY);
  } catch (error) {
    console.error("Failed to read the saved language:", error);
  }

  if (isLanguageCode(saved)) {
    await applyLanguage(saved);
    return true;
  }
  await applyLanguage(getDeviceLanguage());
  return false;
};

export default i18n;
