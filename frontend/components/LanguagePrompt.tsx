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
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, useColorScheme, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import LanguageOptions from "@/components/LanguageOptions";
import { Colors } from "@/constants/Colors";
import { getLanguage, restoreLanguage } from "@/utils/i18n";

/**
 * Restores the saved language on launch, and asks for one if none was chosen
 * yet, with the device language preselected.
 *
 * It covers the navigator instead of replacing it, because startup code may
 * navigate while the prompt is open.
 */
const LanguagePrompt = () => {
  const { t } = useTranslation();
  const styles = createStyles(useColorScheme() ?? "light");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    restoreLanguage().then((hasChosen) => setVisible(!hasChosen));
  }, []);

  if (!visible) return null;

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <SafeAreaView
        style={styles.content}
        edges={["top", "bottom", "left", "right"]}
      >
        <Ionicons name="language" size={56} color={Colors.companyOrange} />
        <Text style={styles.title} accessibilityRole="header">
          {t("language.choose")}
        </Text>
        <LanguageOptions
          selected={getLanguage()}
          onSelected={() => setVisible(false)}
        />
        <Text style={styles.hint}>{t("language.changeLater")}</Text>
      </SafeAreaView>
    </View>
  );
};

export default LanguagePrompt;

const createStyles = (colorScheme: "light" | "dark") =>
  StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 1000,
      elevation: 1000,
      backgroundColor: Colors[colorScheme].primaryBackgroundColor,
    },
    content: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 32,
    },
    title: {
      color: Colors[colorScheme].text,
      fontSize: 24,
      lineHeight: 36,
      fontWeight: "700",
      textAlign: "center",
      marginTop: 16,
      marginBottom: 32,
    },
    hint: {
      color: Colors[colorScheme].primaryTextColor,
      fontSize: 14,
      lineHeight: 22,
      textAlign: "center",
      marginTop: 24,
    },
  });
