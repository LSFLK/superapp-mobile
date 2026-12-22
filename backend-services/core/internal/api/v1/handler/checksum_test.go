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
package handler

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/auth"
	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/models"

	"github.com/go-chi/chi/v5"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

// SHA-256 of "test"
const testChecksum = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"

type stubFileService struct{}

func (stubFileService) UploadFile(fileName string, _ []byte) (string, error) {
	return "https://files.example.com/" + fileName, nil
}

func (stubFileService) DeleteFile(string) error { return nil }

func TestUploadFile_ReturnsChecksum(t *testing.T) {
	w := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodPost, "/files?fileName=app.zip", strings.NewReader("test"))
	NewFileHandler(stubFileService{}, 1).UploadFile(w, r)

	var response fileUploadResponse
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
		t.Fatalf("Failed to decode response %q: %v", w.Body.String(), err)
	}
	if response.Checksum != testChecksum {
		t.Errorf("Expected checksum %s, got %s", testChecksum, response.Checksum)
	}
}

func TestVersionChecksum(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "test.db")), &gorm.Config{})
	if err != nil {
		t.Fatalf("Failed to open database: %v", err)
	}
	if err := db.AutoMigrate(&models.MicroApp{}, &models.MicroAppVersion{}, &models.MicroAppRole{}, &models.MicroAppConfig{}); err != nil {
		t.Fatalf("Failed to migrate database: %v", err)
	}
	if err := db.Create(&models.MicroApp{MicroAppID: "news", Name: "News", Active: models.StatusActive, CreatedBy: "a@example.com"}).Error; err != nil {
		t.Fatalf("Failed to seed database: %v", err)
	}

	post := func(handle http.HandlerFunc, body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		routeCtx := chi.NewRouteContext()
		routeCtx.URLParams.Add(urlParamAppID, "news")
		r = r.WithContext(context.WithValue(r.Context(), chi.RouteCtxKey, routeCtx))
		w := httptest.NewRecorder()
		handle(w, auth.SetUserInfo(r, &auth.CustomJwtPayload{Email: "a@example.com"}))
		return w
	}
	version := func(checksum string) string {
		return fmt.Sprintf(`{"version":"1.0.0","build":1,"downloadUrl":"u","checksum":%q}`, checksum)
	}
	app := func(checksum string) string {
		return fmt.Sprintf(`{"appId":"news","name":"News","versions":[%s]}`, version(checksum))
	}

	// Both endpoints that save versions must store, and also clear, the checksum
	endpoints := []struct {
		name   string
		handle http.HandlerFunc
		body   func(checksum string) string
	}{
		{"version endpoint", NewMicroAppVersionHandler(db).UpsertVersion, version},
		{"micro app endpoint", NewMicroAppHandler(db).Upsert, app},
	}
	for _, endpoint := range endpoints {
		t.Run(endpoint.name, func(t *testing.T) {
			for _, checksum := range []string{testChecksum, ""} {
				if w := post(endpoint.handle, endpoint.body(checksum)); w.Code != http.StatusCreated {
					t.Fatalf("Expected 201 for checksum %q, got %d: %s", checksum, w.Code, w.Body.String())
				}
				var saved models.MicroApp
				if err := db.Preload("Versions").Where("micro_app_id = ?", "news").First(&saved).Error; err != nil {
					t.Fatalf("Failed to load micro app: %v", err)
				}
				versions := NewMicroAppHandler(db).convertToResponseFromPreloaded(saved).Versions
				if len(versions) != 1 || versions[0].Checksum == nil || *versions[0].Checksum != checksum {
					t.Errorf("Expected one version with checksum %q, got %+v", checksum, versions)
				}
			}
			if w := post(endpoint.handle, endpoint.body("not-a-checksum")); w.Code != http.StatusBadRequest {
				t.Errorf("Expected 400 for an invalid checksum, got %d", w.Code)
			}
		})
	}
}
