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
import { AUTH_CONFIG } from "@/config/authConfig";
import { MOCK_AUTH } from "@/constants/Constants";
import { setAuth, setAuthWithCheck } from "@/context/slices/authSlice";
import { setUserInfo } from "@/context/slices/userInfoSlice";
import { AppDispatch } from "@/context/store";
import { mockSignIn, processNativeAuthResult } from "@/services/authService";
import { MOCK_USER } from "@/services/mockAuthService";
import { AuthorizeResult, authorize } from "react-native-app-auth";
import { useDispatch } from "react-redux";

export const useSignInWithAsgardeo = () => {
  const dispatch = useDispatch<AppDispatch>();

  const signIn = async () => {
    try {
      if (MOCK_AUTH) {
        const mockAuthData = await mockSignIn();
        dispatch(setUserInfo(MOCK_USER));
        dispatch(setAuth(mockAuthData));
        return;
      }

      const authState: AuthorizeResult = await authorize(AUTH_CONFIG);
      const authData = await processNativeAuthResult(authState);
      if (authData) {
        dispatch(setAuth(authData));
        dispatch(setAuthWithCheck(authData));
      }
    } catch (error) {
      console.error("Authentication failed:", error);
    }
  };

  return signIn;
};
