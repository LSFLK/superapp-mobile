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
import { MOCK_AUTH_TOKEN_URL } from "@/constants/Constants";
import type { UserInfo } from "@/context/slices/userInfoSlice";
import type { AuthData } from "@/services/authService";
import axios from "axios";
import { jwtDecode } from "jwt-decode";

const REQUEST_TIMEOUT_MS = 5000;
const MOCK_REFRESH_TOKEN = "mock-refresh-token";

export const MOCK_USER: UserInfo = {
  workEmail: "dev@example.com",
  firstName: "Dev",
  lastName: "User",
  userThumbnail: null,
};

// Unsigned JWT for MOCK_USER that expires in 2100. The backend rejects it, so it only
// supports working on the UI.
export const MOCK_ACCESS_TOKEN =
  "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJpc3MiOiJtb2NrIiwiZW1haWwiOiJkZXZAZXhhbXBsZS5jb20iLCJnaXZlbl9uYW1lIjoiRGV2IiwiZmFtaWx5X25hbWUiOiJVc2VyIiwiZ3JvdXBzIjpbImFkbWluIiwidXNlciJdLCJleHAiOjQxMDI0NDQ4MDB9.mock";

/**
 * Get mock auth data: a token signed by the local token service when
 * MOCK_AUTH_TOKEN_URL is set and reachable, otherwise the hardcoded token.
 */
export const getMockAuthData = async (): Promise<AuthData> => {
  const accessToken = await fetchSignedToken();
  const exp = jwtDecode<{ exp: number }>(accessToken).exp;

  return {
    accessToken,
    refreshToken: MOCK_REFRESH_TOKEN,
    idToken: accessToken,
    email: MOCK_USER.workEmail,
    expiresAt: exp * 1000,
  };
};

export const isMockAuthData = (authData: AuthData): boolean =>
  authData.refreshToken === MOCK_REFRESH_TOKEN;

const fetchSignedToken = async (): Promise<string> => {
  if (!MOCK_AUTH_TOKEN_URL) return MOCK_ACCESS_TOKEN;

  try {
    const body = new URLSearchParams({
      grant_type: "user_context",
      user_email: MOCK_USER.workEmail,
      microapp_id: "superapp-mobile",
    });
    const { data } = await axios.post(MOCK_AUTH_TOKEN_URL, body.toString(), {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      timeout: REQUEST_TIMEOUT_MS,
    });
    if (!data?.access_token) throw new Error("No access token in response");
    return data.access_token;
  } catch (error) {
    console.warn(
      "Local token service unavailable, using the hardcoded mock token. Backend requests will be rejected.",
      error
    );
    return MOCK_ACCESS_TOKEN;
  }
};
