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
import React, { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
} from "react-native";
import { useTranslation } from "react-i18next";
import LanguageOptions from "@/components/LanguageOptions";
import ProfileListItem from "@/components/ProfileListItem";
import { Colors } from "@/constants/Colors";
import { getLanguage, LANGUAGES } from "@/utils/i18n";

/** Profile row that shows the current language and lets the user change it. */
const LanguagePicker = () => {
  const { t } = useTranslation();
  const styles = createStyles(useColorScheme() ?? "light");
  const [open, setOpen] = useState(false);

  const selected = getLanguage();
  const close = () => setOpen(false);

  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        activeOpacity={0.6}
        accessibilityRole="button"
      >
        <ProfileListItem
          icon="language"
          title={t("language.title")}
          value={LANGUAGES.find(({ code }) => code === selected)?.label}
        />
      </TouchableOpacity>

      <Modal
        transparent
        visible={open}
        animationType="fade"
        onRequestClose={close}
      >
        <Pressable style={styles.overlay} onPress={close} accessible={false}>
          {/* Keeps taps inside the card from closing the picker */}
          <Pressable style={styles.card} accessible={false}>
            <Text style={styles.title} accessibilityRole="header">
              {t("language.choose")}
            </Text>
            <LanguageOptions selected={selected} onSelected={close} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

export default LanguagePicker;

const createStyles = (colorScheme: "light" | "dark") =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "center",
      padding: 24,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
    },
    card: {
      padding: 24,
      borderRadius: 16,
      backgroundColor: Colors[colorScheme].primaryBackgroundColor,
    },
    title: {
      color: Colors[colorScheme].text,
      fontSize: 18,
      lineHeight: 28,
      fontWeight: "600",
      textAlign: "center",
      marginBottom: 20,
    },
  });
