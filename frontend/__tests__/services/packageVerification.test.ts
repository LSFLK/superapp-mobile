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
import { createHash } from "crypto";
import * as FileSystem from "expo-file-system";
import JSZip from "jszip";
import { UpdateUserConfiguration } from "@/services/userConfigService";
import { downloadMicroApp } from "@/services/appStoreService";

jest.mock("expo-file-system", () => ({
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64" },
  deleteAsync: jest.fn(),
  downloadAsync: jest.fn(),
  getInfoAsync: jest.fn(),
  makeDirectoryAsync: jest.fn(),
  moveAsync: jest.fn(),
  readAsStringAsync: jest.fn(),
  writeAsStringAsync: jest.fn(),
}));
jest.mock("@/services/userConfigService", () => ({
  UpdateUserConfiguration: jest.fn(),
}));
jest.mock("@/context/store", () => ({
  store: {
    getState: () => ({
      auth: { accessToken: "token" },
      apps: { apps: [], downloading: [] },
    }),
  },
}));

const ZIP_URI = expect.stringMatching(/\/news\.zip$/);
const mockFiles = FileSystem as jest.Mocked<typeof FileSystem>;

const install = (checksum?: string) =>
  downloadMicroApp(jest.fn(), "news", "https://x/news.zip", jest.fn(), checksum);

describe("package verification", () => {
  let checksum: string;

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});

    const zip = new JSZip().file("index.html", "<html></html>");
    const content = await zip.generateAsync({ type: "nodebuffer" });
    checksum = createHash("sha256").update(content).digest("hex");

    mockFiles.downloadAsync.mockResolvedValue({ status: 200 } as any);
    mockFiles.getInfoAsync.mockResolvedValue({ exists: true, size: 1 } as any);
    mockFiles.readAsStringAsync.mockImplementation(async (uri) =>
      uri.endsWith(".zip") ? content.toString("base64") : "{}"
    );
  });

  it("installs a package that matches its checksum", async () => {
    await install(checksum);

    expect(mockFiles.writeAsStringAsync).toHaveBeenCalled();
    expect(UpdateUserConfiguration).toHaveBeenCalledTimes(1);
  });

  it("deletes a package that does not match, without extracting it", async () => {
    await install("0".repeat(64));

    expect(mockFiles.writeAsStringAsync).not.toHaveBeenCalled();
    expect(mockFiles.deleteAsync).toHaveBeenCalledWith(ZIP_URI, {
      idempotent: true,
    });
  });

  it("installs a package uploaded before checksums were recorded", async () => {
    await install(undefined);

    expect(mockFiles.writeAsStringAsync).toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalled();
  });
});
