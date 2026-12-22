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
import NotFound from "@/components/NotFound";
import Scanner from "@/components/Scanner";
import { Colors } from "@/constants/Colors";
import {
  FULL_SCREEN_VIEWING_MODE,
  isIos,
} from "@/constants/Constants";
import { MicroAppParams } from "@/types/navigation";
import { getInjectedJavaScript } from "@/utils/bridge";
import { documentDirectory } from "expo-file-system";
import { Stack, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import {
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";
import prompt from "react-native-prompt-android";
import { WebView } from "react-native-webview";
import { useMicroApp } from "@/hooks/useMicroApp";
import { Trans, useTranslation } from "react-i18next";

WebBrowser.maybeCompleteAuthSession();

const MicroApp = () => {
  const { t } = useTranslation();
  const params = useLocalSearchParams<MicroAppParams>();
  const { webViewUri, appName, displayMode } = params;
  
  const colorScheme = useColorScheme();
  const styles = createStyles(colorScheme ?? "light");
  const shouldShowHeader: boolean = displayMode !== FULL_SCREEN_VIEWING_MODE;

  const {
    isScannerVisible,
    hasError,
    webUri,
    isDeveloper,
    isTotp,
    insets,
    webviewRef,
    onMessage,
    handleError,
    handleLoadStart,
    handleLoadEnd,
    reloadWebView,
    handleQRScan,
    handleChangeWebUri,
  } = useMicroApp(params);

  const renderWebView = (webViewUri: string) => {
    // Check if web view uri is available
    if (!webViewUri) {
      Alert.alert(t("common.error"), t("microApp.notFound"));
      return <NotFound />;
    }

    return (
      <View style={{ flex: 1 }}>
        {hasError ? (
          isDeveloper ? (
            <View style={styles.errorContainer}>
              <Text style={styles.errorTitle}>{t("microApp.devErrorTitle")}</Text>
              <Text style={styles.errorMessage}>
                <Trans
                  i18nKey="microApp.devError"
                  values={{ url: webViewUri }}
                  components={{ bold: <Text style={styles.bold} /> }}
                />
              </Text>
              <TouchableOpacity
                onPress={reloadWebView}
                style={styles.retryButton}
              >
                <Text style={styles.retryText}>{t("microApp.tryAgain")}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.errorContainer}>
              <Text style={styles.errorTitle}>{t("microApp.errorTitle")}</Text>
              <Text style={styles.errorMessage}>
                {t("microApp.error")}
              </Text>
            </View>
          )
        ) : (
          <View style={{ flex: 1, paddingBottom: insets.bottom }}>
            <WebView
              ref={webviewRef}
              originWhitelist={["*"]}
              source={{
                uri: isDeveloper
                  ? webViewUri
                  : `${documentDirectory}${webViewUri}`,
              }}
              allowFileAccess
              allowUniversalAccessFromFileURLs
              allowingReadAccessToURL="file:///"
              style={{ flex: 1 }}
              onMessage={onMessage}
              onError={handleError}
              onLoadStart={handleLoadStart}
              onLoadEnd={handleLoadEnd}
              onShouldStartLoadWithRequest={() => true}
              domStorageEnabled
              webviewDebuggingEnabled={isDeveloper}
              injectedJavaScriptBeforeContentLoaded={getInjectedJavaScript()}
            />
          </View>
        )}
      </View>
    );
  };

  return (
    <>
      {!shouldShowHeader && (
        <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
      )}
      <Stack.Screen
        options={{
          title: shouldShowHeader ? appName : "",
          headerShown: shouldShowHeader,
          headerRight: () =>
            isDeveloper && shouldShowHeader ? (
              <TouchableOpacity
                onPressIn={() => {
                  if (isIos) {
                    Alert.prompt(
                      t("microApp.appUrl"),
                      t("microApp.enterAppUrl"),
                      [
                        {
                          text: t("common.cancel"),
                          style: "cancel",
                        },
                        {
                          text: t("common.ok"),
                          onPress: (value) => {
                            handleChangeWebUri(value);
                          },
                        },
                      ],
                      "plain-text",
                      webUri
                    );
                  } else {
                    prompt(
                      t("microApp.appUrl"),
                      t("microApp.enterAppUrl"),
                      [
                        {
                          text: t("common.cancel"),
                          onPress: () => console.log("Cancel Pressed"),
                          style: "cancel",
                        },
                        {
                          text: t("common.ok"),
                          onPress: (value) => {
                            handleChangeWebUri(value);
                          },
                          style: "default",
                        },
                      ],
                      {
                        type: "plain-text",
                        cancelable: false,
                        defaultValue: webUri,
                      }
                    );
                  }
                }}
                hitSlop={20}
              >
                <Text style={styles.headerText}>{t("microApp.appUrl")}</Text>
              </TouchableOpacity>
            ) : null,
        }}
      />
      <View style={styles.container}>
        {isScannerVisible && (
          <View style={styles.scannerOverlay}>
            <Scanner
              onScan={handleQRScan}
              message={
                isTotp
                  ? t("camera.totpMessage")
                  : undefined
              }
            />
          </View>
        )}

        {!shouldShowHeader ? (
          <View
            style={[
              styles.webViewContainer,
              isScannerVisible && styles.webViewHidden,
              { paddingTop: insets.top },
            ]}
          >
            {renderWebView(isDeveloper ? webUri : webViewUri)}
          </View>
        ) : (
          <View
            style={[
              styles.webViewContainer,
              isScannerVisible && styles.webViewHidden,
            ]}
          >
            {renderWebView(isDeveloper ? webUri : webViewUri)}
          </View>
        )}
      </View>
    </>
  );
};

export default MicroApp;

const createStyles = (colorScheme: "light" | "dark") =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    scannerOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    webViewContainer: {
      flex: 1,
      opacity: 1,
      pointerEvents: "auto",
    },
    webViewHidden: {
      opacity: 0,
      pointerEvents: "none",
    },
    headerText: {
      fontWeight: "600",
      color: Colors[colorScheme].primaryTextColor,
    },
    errorContainer: {
      flex: 1,
      padding: 24,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: Colors[colorScheme].primaryBackgroundColor,
    },
    errorTitle: {
      fontSize: 18,
      fontWeight: "bold",
      marginBottom: 15,
      color: Colors.companyOrange,
    },
    errorMessage: {
      fontSize: 14,
      color: Colors[colorScheme].primaryTextColor,
      textAlign: "center",
      marginBottom: 25,
      paddingHorizontal: 20,
    },
    bold: {
      fontWeight: "bold",
    },
    retryButton: {
      paddingVertical: 10,
      paddingHorizontal: 25,
      backgroundColor: Colors.companyOrange,
      borderRadius: 8,
    },
    retryText: {
      fontSize: 16,
      lineHeight: 20,
      color: Colors[colorScheme].primaryBackgroundColor,
      fontWeight: "600",
    },
  });
