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
import { HapticTab } from "@/components/HapticTab";
import TabBarBackground from "@/components/ui/TabBarBackground";
import { Colors } from "@/constants/Colors";
import { RootState } from "@/context/store";
import { useRestoreLastTab } from "@/hooks/useRestoreLastTab";
import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Platform, View } from "react-native";
import { Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";

type TabType = {
  name: string;
  options: {
    headerShown: boolean;
    title: "tabs.feed" | "tabs.myApps" | "tabs.profile";
    icon: keyof typeof Ionicons.glyphMap;
    iconFocused: keyof typeof Ionicons.glyphMap;
    href: Href | null;
  };
};

const tabs: TabType[] = [
  {
    name: "index",
    options: {
      headerShown: true,
      title: "tabs.feed",
      icon: "layers-outline",
      iconFocused: "layers-sharp",
      href: "/",
    },
  },
  {
    name: "apps",
    options: {
      headerShown: false,
      title: "tabs.myApps",
      icon: "apps-outline",
      iconFocused: "apps",
      href: "/apps",
    },
  },
  {
    name: "profile",
    options: {
      headerShown: true,
      title: "tabs.profile",
      icon: "person-circle-outline",
      iconFocused: "person-circle",
      href: "/profile",
    },
  },
];

export default function TabLayout() {
  const { t } = useTranslation();
  // Load last active tab and navigate to it
  useRestoreLastTab();
  const insets = useSafeAreaInsets();
  const isLoggingOut = useSelector((state: RootState) => state.auth.isLoggingOut);
  const tabBarHeight = 60 + insets.bottom;

  return (
    <>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: Colors.companyOrange,
          headerShown: true,
          tabBarButton: HapticTab,
          tabBarBackground: TabBarBackground,
          tabBarStyle: Platform.select({
            ios: {
              position: "absolute",
              paddingTop: 5,
            },
            android: {
              height: tabBarHeight,
              paddingTop: 5,
              paddingBottom: insets.bottom,
              borderTopWidth: 0,
              elevation: 0,
            },
            default: {
              height: 60,
              paddingTop: 5,
            },
          }),
        }}
      >
        {tabs.map((tab, index) => (
          <Tabs.Screen
            key={`tab-${index}`}
            name={tab.name}
            options={{
              tabBarAccessibilityLabel: `tab_${tab.name}`,
              headerShown: tab.options.headerShown,
              title: t(tab.options.title),
              headerTitleAllowFontScaling: false,
              href: tab.options.href,
              tabBarIcon: ({ focused, color }) => (
                <Ionicons
                  name={focused ? tab.options.iconFocused : tab.options.icon}
                  size={28}
                  color={color}
                />
              ),
            }}
          />
        ))}
      </Tabs>
      {/* Blocks all touches on the tab bar while signing out, regardless of
          whether tabBarButton's disabled prop is honored by the tab bar's
          internal rendering. */}
      {isLoggingOut && (
        <View
          pointerEvents="auto"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: tabBarHeight,
            zIndex: 999,
          }}
        />
      )}
    </>
  );
}
