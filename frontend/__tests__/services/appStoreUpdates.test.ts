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
import * as FileSystem from "expo-file-system";
import JSZip from "jszip";
import { store } from "@/context/store";
import { setApps } from "@/context/slices/appSlice";
import { APPS } from "@/constants/Constants";
import {
  downloadMicroApp,
  loadMicroAppDetails,
  removeMicroApp,
} from "@/services/appStoreService";
import { UpdateUserConfiguration } from "@/services/userConfigService";
import { apiRequest } from "@/utils/requestHandler";

jest.mock("expo-file-system", () => ({
  documentDirectory: "file:///docs/",
  getInfoAsync: jest.fn(),
  makeDirectoryAsync: jest.fn(),
  downloadAsync: jest.fn(),
  readAsStringAsync: jest.fn(),
  writeAsStringAsync: jest.fn(),
  deleteAsync: jest.fn().mockResolvedValue(undefined),
  moveAsync: jest.fn(),
  EncodingType: { Base64: "base64" },
}));
jest.mock("jszip");
jest.mock("react-native", () => ({ Alert: { alert: jest.fn() } }));
jest.mock("@/constants/Constants", () => ({
  APPS: "apps",
  BASE_URL: "http://base-url",
  DOWNLOADED: "downloaded",
  NOT_DOWNLOADED: "not-downloaded",
  MICRO_APP_STORAGE_DIR: "storage",
  DEFAULT_VIEWING_MODE: "default",
}));
jest.mock("@/services/userConfigService");
jest.mock("@/utils/requestHandler");
jest.mock("expo-secure-store", () => ({
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@react-native-async-storage/async-storage", () => {
  const data: Record<string, string> = {};
  return {
    getItem: jest.fn(async (key: string) => data[key] ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      data[key] = value;
    }),
  };
});
// Real apps reducer, without persistence or the other slices
jest.mock("@/context/store", () => {
  const { configureStore } = jest.requireActual("@reduxjs/toolkit");
  return {
    store: configureStore({
      reducer: {
        apps: jest.requireActual("@/context/slices/appSlice").default,
        auth: () => ({ accessToken: "token" }),
      },
    }),
  };
});

const v1 = { version: "1.0.0", build: 1, downloadUrl: "http://v1" };
const v2 = { version: "2.0.0", build: 2, downloadUrl: "http://v2" };
const downloadAsync = FileSystem.downloadAsync as jest.Mock;
const logout = jest.fn();

const respondWith = (versions: object[] | null) =>
  (apiRequest as jest.Mock).mockResolvedValue({
    data: [{ appId: "app1", name: "App", versions }],
  });
// Loads the app list and waits for background updates to settle
const load = async () => {
  downloadAsync.mockClear();
  await loadMicroAppDetails(store.dispatch, logout);
  for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
};
const failDownloads = (times: number) => {
  for (let i = 0; i < times; i++) {
    downloadAsync.mockRejectedValueOnce(new Error("connection lost"));
  }
};
const currentApp = () => store.getState().apps.apps[0];
const storedApp = async () =>
  JSON.parse((await AsyncStorage.getItem(APPS)) as string)[0];

describe("micro app updates", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    // Skip the delay between attempts
    jest.spyOn(global, "setTimeout").mockImplementation(((fn: () => void) => {
      setImmediate(fn);
    }) as any);
    downloadAsync.mockResolvedValue({ status: 200 });
    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: true, size: 1 });
    (FileSystem.readAsStringAsync as jest.Mock).mockResolvedValue("{}");
    (JSZip.loadAsync as jest.Mock).mockResolvedValue({ files: {} });

    // Start with v1 installed
    await AsyncStorage.setItem(APPS, "[]");
    store.dispatch(setApps([]));
    respondWith([v1]);
    await load();
    await downloadMicroApp(store.dispatch, "app1", v1.downloadUrl, logout);
    (UpdateUserConfiguration as jest.Mock).mockClear();
  });

  it("retries a failed update on the next load, then stops", async () => {
    respondWith([v2, v1]);
    failDownloads(3);
    await load();
    expect(downloadAsync).toHaveBeenCalledTimes(3);
    expect(currentApp().installedVersion).toEqual({ version: "1.0.0", build: 1 });

    await load();
    expect(downloadAsync).toHaveBeenCalledWith("http://v2", expect.any(String), expect.any(Object));
    expect((await storedApp()).installedVersion).toEqual({ version: "2.0.0", build: 2 });

    await load();
    expect(downloadAsync).not.toHaveBeenCalled();
  });

  it("keeps the installed app when an update fails", async () => {
    respondWith([v2, v1]);
    failDownloads(3);
    await load();

    expect(currentApp().status).toBe("downloaded");
    expect(currentApp().webViewUri).toContain("app1-extracted/index.html");
    expect(UpdateUserConfiguration).not.toHaveBeenCalled();
  });

  it("retries updates for apps installed before the version was recorded", async () => {
    const { installedVersion, ...legacyApp } = await storedApp();
    expect(installedVersion).toBeDefined();
    await AsyncStorage.setItem(APPS, JSON.stringify([legacyApp]));
    respondWith([v2, v1]);
    failDownloads(3);

    await load();
    await load();

    expect(downloadAsync).toHaveBeenCalledTimes(1);
    expect(currentApp().installedVersion).toEqual({ version: "2.0.0", build: 2 });
  });

  it("does not start a second download while one is running", async () => {
    respondWith([v2, v1]);
    let finish: (value: object) => void = () => {};
    downloadAsync.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    await load();
    await load();
    expect(downloadAsync).not.toHaveBeenCalled();

    finish({ status: 200 });
    await load();
    expect(currentApp().installedVersion).toEqual({ version: "2.0.0", build: 2 });
  });

  it("does not reinstall an app the user removed", async () => {
    await removeMicroApp(store.dispatch, "app1", logout);
    respondWith([v2, v1]);
    await load();
    expect(downloadAsync).not.toHaveBeenCalled();
    expect(currentApp().installedVersion).toBeUndefined();
  });
});

describe("micro app installation on a poor connection", () => {
  const install = () => downloadMicroApp(store.dispatch, "app1", v1.downloadUrl, logout);
  const updateConfig = UpdateUserConfiguration as jest.Mock;
  const dir = "file:///docs/storage/micro-apps/";

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(global, "setTimeout").mockImplementation(((fn: () => void) => {
      setImmediate(fn);
    }) as any);
    downloadAsync.mockReset().mockResolvedValue({ status: 200 });
    updateConfig.mockReset().mockResolvedValue(true);
    (FileSystem.writeAsStringAsync as jest.Mock).mockReset();
    (JSZip.loadAsync as jest.Mock).mockResolvedValue({
      files: { "index.html": { dir: false, async: async () => "html" } },
    });
    await AsyncStorage.setItem(APPS, "[]");
    store.dispatch(setApps([]));
    respondWith([v1]);
    await load();
  });

  it("recovers when the connection drops during the download", async () => {
    failDownloads(2);
    await install();
    expect(downloadAsync).toHaveBeenCalledTimes(3);
    expect(currentApp().status).toBe("downloaded");
  });

  it("treats an HTTP error as a failed download", async () => {
    downloadAsync.mockResolvedValue({ status: 503 });
    await install();
    expect(JSZip.loadAsync).not.toHaveBeenCalled();
    expect(currentApp().status).not.toBe("downloaded");
  });

  it("keeps the app in the user's list when the install fails", async () => {
    failDownloads(3);
    await install();
    expect(updateConfig).not.toHaveBeenCalled();
    expect(store.getState().apps.downloading).toEqual([]);
  });

  it("does not touch the installed version until extraction succeeds", async () => {
    (FileSystem.writeAsStringAsync as jest.Mock).mockRejectedValue(new Error("disk full"));
    await install();
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(`${dir}app1-extracting/`, expect.anything());
    expect(FileSystem.deleteAsync).not.toHaveBeenCalledWith(`${dir}app1-extracted/`, expect.anything());
    expect(FileSystem.moveAsync).not.toHaveBeenCalled();
  });

  it("moves the extracted files into place once complete", async () => {
    await install();
    expect(FileSystem.writeAsStringAsync).toHaveBeenCalledWith(
      `${dir}app1-extracting/index.html`, "html", expect.anything()
    );
    expect(FileSystem.moveAsync).toHaveBeenCalledWith({
      from: `${dir}app1-extracting/`,
      to: `${dir}app1-extracted/`,
    });
    expect(currentApp().webViewUri).toBe("storage/micro-apps/app1-extracted/index.html");
  });

  it("retries saving the user's app list", async () => {
    updateConfig.mockResolvedValueOnce(false);
    await install();
    expect(updateConfig).toHaveBeenCalledTimes(2);
    expect(currentApp().status).toBe("downloaded");
  });

  it("ignores a second install of the same app while one is running", async () => {
    await Promise.all([install(), install()]);
    expect(downloadAsync).toHaveBeenCalledTimes(1);
  });
});
