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
import { FlatList } from "react-native";
import { render, screen } from "@testing-library/react-native";
import MyApps from "@/app/(tabs)/apps/index";
import Store from "@/app/(tabs)/apps/store";
import { useMyApps } from "@/hooks/useMyApps";
import { useStore } from "@/hooks/useStore";

jest.mock("@/hooks/useMyApps");
jest.mock("@/hooks/useStore");
jest.mock("@/hooks/useTrackActiveScreen", () => ({ useTrackActiveScreen: jest.fn() }));
jest.mock("@react-navigation/bottom-tabs", () => ({ useBottomTabBarHeight: () => 50 }));
jest.mock("@/components/SearchBar", () => "SearchBar");
jest.mock("@/components/SyncingModal", () => "SyncingModal");
jest.mock("@/components/SignInModal", () => "SignInModal");
jest.mock("@/components/SignInMessage", () => "SignInMessage");
jest.mock("@/components/Widget", () => "AppItem");
jest.mock("@/components/ListItem", () => "AppItem");
jest.mock("@/components/WidgetSkeleton", () => ({ WidgetSkeletonGrid: "SkeletonList" }));
jest.mock("@/components/ListItemSkeleton", () => ({ ListItemSkeletonList: "SkeletonList" }));

const refresh = jest.fn();
const state = (refreshing: boolean) => ({
  accessToken: "token",
  filteredApps: [{ appId: "news", name: "News", versions: [] }],
  searchQuery: "",
  isLoading: false,
  syncing: false,
  progress: { done: 0, total: 0 },
  downloading: [],
  installationQueue: [],
  refreshing,
  refresh,
});
const count = (type: string) => screen.UNSAFE_queryAllByType(type as any).length;

describe.each([
  ["My Apps", MyApps, useMyApps],
  ["Store", Store, useStore],
])("%s screen", (_name, Screen, hook) => {
  it("shows the apps and refreshes on pull", () => {
    (hook as jest.Mock).mockReturnValue(state(false));
    render(<Screen />);
    expect(count("AppItem")).toBe(1);
    expect(count("SkeletonList")).toBe(0);

    screen.UNSAFE_getByType(FlatList).props.refreshControl.props.onRefresh();
    expect(refresh).toHaveBeenCalled();
  });

  it("shows the skeleton while refreshing", () => {
    (hook as jest.Mock).mockReturnValue(state(true));
    render(<Screen />);
    expect(count("AppItem")).toBe(0);
    expect(count("SkeletonList")).toBe(1);
    expect(screen.UNSAFE_getByType(FlatList).props.refreshControl.props.refreshing).toBe(true);
  });
});
