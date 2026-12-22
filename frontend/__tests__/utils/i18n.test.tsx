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
import React from "react";
import { Text } from "react-native";
import { Trans } from "react-i18next";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLocales } from "expo-localization";
import LanguagePicker from "@/components/LanguagePicker";
import LanguagePrompt from "@/components/LanguagePrompt";
import { LANGUAGE_KEY } from "@/constants/Constants";
import en from "@/locales/en.json";
import si from "@/locales/si.json";
import ta from "@/locales/ta.json";
import { getInjectedJavaScript } from "@/utils/bridge";
import { getBridgeHandler } from "@/utils/bridgeRegistry";
import { formatPubDate } from "@/utils/formatPubDate";
import i18n, { getLanguage, restoreLanguage, setLanguage } from "@/utils/i18n";
import { BridgeContext } from "@/types/bridge.types";

jest.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));

const setDeviceLanguages = (...codes: string[]) =>
  (getLocales as jest.Mock).mockReturnValue(
    codes.map((languageCode) => ({ languageCode }))
  );

const setSavedLanguage = (value: string | null) =>
  (AsyncStorage.getItem as jest.Mock).mockResolvedValue(value);

const flatten = (node: object, prefix = ""): Record<string, string> =>
  Object.entries(node).reduce(
    (all, [key, value]) =>
      typeof value === "string"
        ? { ...all, [prefix + key]: value }
        : { ...all, ...flatten(value, `${prefix}${key}.`) },
    {}
  );

// {{values}} and <tags> that must survive translation
const markers = (text: string) => (text.match(/{{\w+}}|<\/?\w+>/g) ?? []).sort();

beforeEach(async () => {
  jest.clearAllMocks();
  setDeviceLanguages("en");
  setSavedLanguage(null);
  await i18n.changeLanguage("en");
});

describe("locale files", () => {
  const source = flatten(en);

  it.each([
    ["si", flatten(si)],
    ["ta", flatten(ta)],
  ])("%s has the same keys and markers as en", (_code, translated) => {
    expect(Object.keys(translated).sort()).toEqual(Object.keys(source).sort());
    Object.entries(translated).forEach(([key, text]) => {
      expect(text.trim()).not.toBe("");
      expect([key, markers(text)]).toEqual([key, markers(source[key])]);
    });
  });
});

describe("restoreLanguage", () => {
  it("applies the saved language", async () => {
    setSavedLanguage("si");
    setDeviceLanguages("ta");

    expect(await restoreLanguage()).toBe(true);
    expect(i18n.t("tabs.profile")).toBe(si.tabs.profile);
  });

  it("uses the first supported device language when none is saved", async () => {
    setDeviceLanguages("fr", "ta", "en");

    expect(await restoreLanguage()).toBe(false);
    expect(getLanguage()).toBe("ta");
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  it("falls back to English for an unsupported device language", async () => {
    setDeviceLanguages("fr");

    expect(await restoreLanguage()).toBe(false);
    expect(getLanguage()).toBe("en");
  });

  it("ignores an unknown saved value", async () => {
    setSavedLanguage("xx");

    expect(await restoreLanguage()).toBe(false);
  });

  it("still starts when storage cannot be read", async () => {
    (AsyncStorage.getItem as jest.Mock).mockRejectedValue(new Error("disk"));

    expect(await restoreLanguage()).toBe(false);
  });
});

describe("LanguagePrompt", () => {
  it("asks on first launch in the device language, then saves the choice", async () => {
    setDeviceLanguages("si");
    render(<LanguagePrompt />);

    await screen.findByText(si.language.choose);
    fireEvent.press(screen.getByText("தமிழ்"));

    await waitFor(() => expect(screen.toJSON()).toBeNull());
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(LANGUAGE_KEY, "ta");
    expect(getLanguage()).toBe("ta");
  });

  it("does not ask again once a language is saved", async () => {
    setSavedLanguage("ta");
    render(<LanguagePrompt />);

    await waitFor(() => expect(getLanguage()).toBe("ta"));
    expect(screen.toJSON()).toBeNull();
  });
});

describe("links inside translated text", () => {
  it.each(["en", "si", "ta"] as const)("can be pressed in %s", async (code) => {
    await setLanguage(code);
    const onPress = jest.fn();
    render(
      <Text>
        <Trans
          i18nKey="apps.emptyHint"
          components={{ nav: <Text onPress={onPress} /> }}
        />
      </Text>
    );

    fireEvent.press(screen.getByText(i18n.t("tabs.store")));
    expect(onPress).toHaveBeenCalled();
  });
});

describe("LanguagePicker", () => {
  it("changes and saves the language", async () => {
    render(<LanguagePicker />);

    fireEvent.press(screen.getByText(en.language.title));
    fireEvent.press(screen.getByText("සිංහල"));

    await screen.findByText(si.language.title);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(LANGUAGE_KEY, "si");
    await waitFor(() =>
      expect(screen.queryByText(si.language.choose)).toBeNull()
    );
  });
});

describe("micro app bridge", () => {
  // Runs the injected script the way a WebView does
  const loadPage = () => {
    const page: any = { ReactNativeWebView: { postMessage: jest.fn() } };
    new Function("window", getInjectedJavaScript())(page);
    return page;
  };

  it("resolves requestLanguagePreference with the chosen language", async () => {
    await setLanguage("ta");
    const page = loadPage();
    const result = page.nativebridge.requestLanguagePreference();
    const { topic, requestId } = JSON.parse(
      page.ReactNativeWebView.postMessage.mock.calls[0][0]
    );

    const context = {
      resolve: (data: string) =>
        page.nativebridge.resolveLanguagePreference(data, requestId),
    } as unknown as BridgeContext;
    await getBridgeHandler(topic)!(undefined, context);

    await expect(result).resolves.toBe("ta");
  });

  it("sets window.nativeLanguagePreference on every page load", async () => {
    expect(loadPage().nativeLanguagePreference).toBe("en");
    await setLanguage("si");
    expect(loadPage().nativeLanguagePreference).toBe("si");
  });
});

describe("dates", () => {
  it("follow the chosen language", async () => {
    const date = "2025-03-05T12:00:00";
    expect(formatPubDate(date)).toBe("05 MAR, 2025");
    await setLanguage("si");
    expect(formatPubDate(date)).toBe(`05 ${si.months.mar}, 2025`);
  });
});
