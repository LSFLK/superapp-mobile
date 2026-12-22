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
import axios from "axios";
import { isRunningInExpoGo } from "expo";
import * as SecureStore from "expo-secure-store";
import { jwtDecode } from "jwt-decode";
import React from "react";
import { authorize, logout as appLogout } from "react-native-app-auth";
import { Provider } from "react-redux";
import * as Constants from "@/constants/Constants";
import { restoreAuth } from "@/context/slices/authSlice";
import { useSignInWithAsgardeo } from "@/hooks/useSignInWithAsgardeo";
import { loadAuthData, logout, tokenExchange } from "@/services/authService";
import { MOCK_ACCESS_TOKEN, MOCK_USER } from "@/services/mockAuthService";
import { getDevicePushToken } from "@/services/notificationService";
import { getDevicePushTokenAsync } from "expo-notifications";
import { apiRequest } from "@/utils/requestHandler";
import { createMockStore } from "../utils/test-utils";

let mockStore: any;
jest.mock("@/context/store", () => ({ get store() { return mockStore; } }));
jest.mock("@/constants/Constants", () => ({
  __esModule: true,
  ...jest.requireActual("@/constants/Constants"),
  MOCK_AUTH: true,
  MOCK_AUTH_TOKEN_URL: "",
  BASE_URL: "http://backend",
}));
jest.mock("axios", () => {
  const request: any = jest.fn();
  request.post = jest.fn();
  return { __esModule: true, default: request };
});
jest.mock("react-native-app-auth", () => ({ authorize: jest.fn(), logout: jest.fn() }));
jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  getDevicePushTokenAsync: jest.fn(async () => ({ data: "push-token" })),
}));
const mockSecureStore: Record<string, string> = {};
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStore[key] ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => { mockSecureStore[key] = value; }),
  deleteItemAsync: jest.fn(async (key: string) => { delete mockSecureStore[key]; }),
}));

const config = Constants as any;
const request = axios as unknown as jest.Mock & { post: jest.Mock };
const TOKEN_URL = "http://tokens/oauth/token/user";
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const signedToken = (exp: number, id = "") => `${encode({ alg: "RS256" })}.${encode({ email: MOCK_USER.workEmail, exp, id })}.sig`;
const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;

const signIn = async () => {
  mockStore = createMockStore();
  const { result } = renderHook(() => useSignInWithAsgardeo(), {
    wrapper: ({ children }: any) => React.createElement(Provider, { store: mockStore, children }),
  });
  await act(async () => { await result.current(); });
  return mockStore.getState();
};

beforeEach(() => {
  jest.clearAllMocks();
  Object.keys(mockSecureStore).forEach((key) => delete mockSecureStore[key]);
  config.MOCK_AUTH = true;
  config.MOCK_AUTH_TOKEN_URL = "";
});

describe("mock sign-in", () => {
  it("signs in the hardcoded user without calling the native module", async () => {
    const { auth, userInfo } = await signIn();

    expect(authorize).not.toHaveBeenCalled();
    expect(auth.accessToken).toBe(MOCK_ACCESS_TOKEN);
    expect(auth.email).toBe("dev@example.com");
    expect(userInfo.userInfo).toEqual(MOCK_USER);
    expect(jwtDecode<any>(MOCK_ACCESS_TOKEN)).toMatchObject({ given_name: "Dev", family_name: "User" });
  });

  it("uses a token signed by the local token service in API requests", async () => {
    config.MOCK_AUTH_TOKEN_URL = TOKEN_URL;
    const token = signedToken(inOneHour());
    request.post.mockResolvedValue({ data: { access_token: token } });
    request.mockResolvedValue({ status: 200, data: [] });
    await signIn();

    expect(request.post.mock.calls[0].slice(0, 2)).toEqual([
      TOKEN_URL,
      "grant_type=user_context&user_email=dev%40example.com&microapp_id=superapp-mobile",
    ]);
    await apiRequest({ url: "http://backend/micro-apps" }, jest.fn());
    expect(request.mock.calls[0][0].headers.Authorization).toBe(`Bearer ${token}`);
  });

  it("falls back to the hardcoded token when the token service is unreachable", async () => {
    config.MOCK_AUTH_TOKEN_URL = TOKEN_URL;
    request.post.mockRejectedValue(new Error("Network Error"));
    expect((await signIn()).auth.accessToken).toBe(MOCK_ACCESS_TOKEN);
  });

  it("restores the session and renews an expired token", async () => {
    config.MOCK_AUTH_TOKEN_URL = TOKEN_URL;
    const renewed = signedToken(inOneHour(), "renewed");
    request.post
      .mockResolvedValueOnce({ data: { access_token: signedToken(1) } })
      .mockResolvedValueOnce({ data: { access_token: renewed } });
    await signIn();

    mockStore = createMockStore();
    await mockStore.dispatch(restoreAuth());
    expect(mockStore.getState().auth.accessToken).toBe(renewed);
  });

  it("stays signed in when the backend rejects the hardcoded token", async () => {
    await signIn();
    request.mockRejectedValue({ response: { status: 401 } });
    const onLogout = jest.fn();

    await expect(apiRequest({ url: "http://backend/micro-apps" }, onLogout)).rejects.toBeDefined();
    expect(await tokenExchange(jest.fn() as any, "", "", "app", onLogout)).toBe(MOCK_ACCESS_TOKEN);
    expect(request.post).not.toHaveBeenCalled();
    expect(onLogout).not.toHaveBeenCalled();
    expect(await loadAuthData()).not.toBeNull();
  });

  it("signs out without calling the native module", async () => {
    await signIn();
    await logout();
    expect(appLogout).not.toHaveBeenCalled();
    expect(await loadAuthData()).toBeNull();
  });
});

describe("without mock sign-in", () => {
  it("uses the native sign-in", async () => {
    config.MOCK_AUTH = false;
    (authorize as jest.Mock).mockResolvedValue({ accessToken: signedToken(inOneHour()), idToken: signedToken(inOneHour()), refreshToken: "real" });
    const { auth, userInfo } = await signIn();
    expect(authorize).toHaveBeenCalledTimes(1);
    expect(auth.refreshToken).toBe("real");
    expect(userInfo.userInfo).toBeNull();
  });

  it("drops a leftover mock session", async () => {
    await signIn();
    config.MOCK_AUTH = false;
    expect(await loadAuthData()).toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalled();
  });
});

describe("push token", () => {
  it("is not requested in Expo Go", async () => {
    (isRunningInExpoGo as jest.Mock).mockReturnValueOnce(true);
    expect(await getDevicePushToken()).toBeNull();
    expect(getDevicePushTokenAsync).not.toHaveBeenCalled();
    expect(await getDevicePushToken()).toBe("push-token");
  });
});
