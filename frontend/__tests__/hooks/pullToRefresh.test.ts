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

import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { Alert } from "react-native";
import { Provider } from "react-redux";
import { APP_LIST_CONFIG_KEY, DOWNLOADED } from "@/constants/Constants";
import { addDownloading, setApps } from "@/context/slices/appSlice";
import { useMyApps } from "@/hooks/useMyApps";
import { useStore } from "@/hooks/useStore";
import {
  downloadMicroApp,
  loadMicroAppDetails,
  removeMicroApp,
} from "@/services/appStoreService";
import { apiRequest } from "@/utils/requestHandler";
import { createMockStore } from "../utils/test-utils";

jest.mock("@/services/appStoreService");
jest.mock("@/services/authService", () => ({ logout: jest.fn() }));
jest.mock("@/utils/requestHandler");

const load = loadMicroAppDetails as jest.Mock;
const app = (appId: string, status?: string) =>
  ({ appId, name: appId, description: "", status, versions: [{ version: "1", downloadUrl: `http://${appId}` }] }) as any;
const configFor = (...appIds: string[]) => [
  { email: "user@example.com", configKey: APP_LIST_CONFIG_KEY, configValue: appIds, isActive: 1 },
];
const respondWithConfig = (...appIds: string[]) =>
  (apiRequest as jest.Mock).mockResolvedValue({ status: 200, data: configFor(...appIds) });
const flush = () => act(async () => { await new Promise((r) => setImmediate(r)); });

const setup = async <T,>(hook: () => T) => {
  const store = createMockStore({
    auth: { accessToken: "token", email: "user@example.com" },
    apps: { apps: [app("news", DOWNLOADED)], downloading: [] },
  } as any);
  const syncingStates: boolean[] = [];
  const { result } = renderHook(
    () => {
      const value = hook();
      syncingStates.push((value as any).syncing);
      return value;
    },
    { wrapper: ({ children }: any) => React.createElement(Provider, { store, children }) }
  );
  await flush();
  return { store, result, syncingStates };
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  load.mockResolvedValue(true);
  respondWithConfig("news");
});

describe("My Apps pull-to-refresh", () => {
  it("syncs apps with the server without showing the syncing modal", async () => {
    const { store, result, syncingStates } = await setup(useMyApps);
    expect(syncingStates).toContain(true); // the login sync still shows the modal
    syncingStates.length = 0;

    // Access changed on the server: weather was added and news removed
    load.mockImplementation(async (dispatch) => {
      dispatch(setApps([app("news", DOWNLOADED), app("weather")]));
      return true;
    });
    respondWithConfig("weather");
    await act(async () => { await result.current.refresh(); });
    await flush();

    expect(downloadMicroApp).toHaveBeenCalledTimes(1);
    expect(downloadMicroApp).toHaveBeenCalledWith(store.dispatch, "weather", "http://weather", expect.anything());
    expect(removeMicroApp).toHaveBeenCalledTimes(1);
    expect(removeMicroApp).toHaveBeenCalledWith(store.dispatch, "news", expect.anything());
    expect(syncingStates).not.toContain(true);
    expect(result.current.refreshing).toBe(false);
  });

  it("keeps the installed apps and shows an error when the app list fails to load", async () => {
    const { result } = await setup(useMyApps);
    load.mockResolvedValue(false);
    await act(async () => { await result.current.refresh(); });

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(removeMicroApp).not.toHaveBeenCalled();
    expect(result.current.filteredApps).toHaveLength(1);
    expect(result.current.refreshing).toBe(false);
  });

  it("does not remove apps when the user configuration fails to load", async () => {
    const { result } = await setup(useMyApps);
    (apiRequest as jest.Mock).mockRejectedValue(new Error("Network Error"));
    await act(async () => { await result.current.refresh(); });

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(removeMicroApp).not.toHaveBeenCalled();
    expect(result.current.refreshing).toBe(false);
  });

  it("does not refresh while an app is downloading", async () => {
    const { store, result } = await setup(useMyApps);
    load.mockClear();
    await act(async () => { store.dispatch(addDownloading("news")); });
    await act(async () => { await result.current.refresh(); });
    expect(load).not.toHaveBeenCalled();
  });
});

describe("Store pull-to-refresh", () => {
  it("reloads the available apps and reports progress", async () => {
    const { result } = await setup(useStore);
    let finish: (loaded: boolean) => void = () => {};
    load.mockClear().mockReturnValue(new Promise((resolve) => (finish = resolve)));

    let refreshed: Promise<void>;
    act(() => { refreshed = result.current.refresh(); });
    expect(result.current.refreshing).toBe(true);
    expect(result.current.isLoading).toBe(false);

    await act(async () => { finish(true); await refreshed; });
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current.refreshing).toBe(false);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it("shows an error when the apps fail to load", async () => {
    const { result } = await setup(useStore);
    load.mockResolvedValue(false);
    await act(async () => { await result.current.refresh(); });
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(result.current.refreshing).toBe(false);
  });

  it("does not refresh while an app is downloading", async () => {
    const { store, result } = await setup(useStore);
    load.mockClear();
    await act(async () => { store.dispatch(addDownloading("news")); });
    await act(async () => { await result.current.refresh(); });
    expect(load).not.toHaveBeenCalled();
  });
});
