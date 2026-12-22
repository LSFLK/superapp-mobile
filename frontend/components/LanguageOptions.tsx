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
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import { LANGUAGES, LanguageCode, setLanguage } from "@/utils/i18n";

type LanguageOptionsProps = {
  selected: LanguageCode;
  /** Called once the chosen language is applied and saved */
  onSelected: () => void;
};

/** List of the supported languages, each shown in its own script. */
const LanguageOptions = ({ selected, onSelected }: LanguageOptionsProps) => {
  const styles = createStyles(useColorScheme() ?? "light");

  const handlePress = async (code: LanguageCode) => {
    await setLanguage(code);
    onSelected();
  };

  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {LANGUAGES.map(({ code, label }) => {
        const isSelected = code === selected;
        return (
          <TouchableOpacity
            key={code}
            style={[styles.option, isSelected && styles.optionSelected]}
            onPress={() => handlePress(code)}
            activeOpacity={0.6}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            accessibilityLanguage={code}
          >
            <Text style={styles.label}>{label}</Text>
            {isSelected && (
              <Ionicons name="checkmark" size={22} color={Colors.companyOrange} />
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

export default LanguageOptions;

const createStyles = (colorScheme: "light" | "dark") =>
  StyleSheet.create({
    list: {
      width: "100%",
      gap: 12,
    },
    option: {
      minHeight: 56,
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: "transparent",
      backgroundColor: Colors[colorScheme].ternaryBackgroundColor,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    optionSelected: {
      borderColor: Colors.companyOrange,
    },
    label: {
      color: Colors[colorScheme].text,
      fontSize: 18,
      lineHeight: 28,
    },
  });
