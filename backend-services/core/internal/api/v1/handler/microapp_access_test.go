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
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/api/v1/dto"
	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/auth"
	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/config"
	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/models"

	"github.com/go-chi/chi/v5"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

// setupTestDB creates a database with one "payroll" app restricted to the "hr" group.
func setupTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "test.db")), &gorm.Config{})
	if err != nil {
		t.Fatalf("Failed to open database: %v", err)
	}
	if err := db.AutoMigrate(&models.MicroApp{}, &models.MicroAppVersion{}, &models.MicroAppRole{}, &models.MicroAppConfig{}); err != nil {
		t.Fatalf("Failed to migrate database: %v", err)
	}
	app := models.MicroApp{
		MicroAppID: "payroll",
		Name:       "Payroll",
		Active:     models.StatusActive,
		CreatedBy:  "admin@example.com",
		Versions: []models.MicroAppVersion{
			{Version: "1.9.0", Build: 9, DownloadURL: "u9", Active: models.StatusActive, CreatedBy: "admin@example.com"},
			{Version: "1.10.0", Build: 10, DownloadURL: "u10", Active: models.StatusActive, CreatedBy: "admin@example.com"},
			{Version: "1.0.0", Build: 1, DownloadURL: "u1", Active: models.StatusActive, CreatedBy: "admin@example.com"},
		},
		Roles: []models.MicroAppRole{{Role: "hr", Active: models.StatusActive, CreatedBy: "admin@example.com"}},
	}
	if err := db.Create(&app).Error; err != nil {
		t.Fatalf("Failed to seed database: %v", err)
	}
	return db
}

func requestAs(method, body string, groups ...string) *http.Request {
	r := httptest.NewRequest(method, "/", strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	return auth.SetUserInfo(r, &auth.CustomJwtPayload{Email: "user@example.com", Groups: groups})
}

func TestExchangeToken_ChecksUserGroups(t *testing.T) {
	db := setupTestDB(t)
	tests := []struct {
		name       string
		appID      string
		groups     []string
		wantStatus int
		wantIssued bool
	}{
		{"user in an allowed group", "payroll", []string{"staff", "hr"}, http.StatusOK, true},
		{"user in another group", "payroll", []string{"staff"}, http.StatusForbidden, false},
		{"user without groups", "payroll", nil, http.StatusForbidden, false},
		{"unknown app", "missing", []string{"hr"}, http.StatusNotFound, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			issued := false
			idp := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				issued = true
				w.Write([]byte(`{"access_token":"token","expires_in":3600}`))
			}))
			defer idp.Close()

			h := NewTokenHandler(db, &config.Config{InternalIdPBaseURL: idp.URL}, nil)
			w := httptest.NewRecorder()
			h.ExchangeToken(w, requestAs(http.MethodPost, `{"microapp_id":"`+tt.appID+`"}`, tt.groups...))

			if w.Code != tt.wantStatus {
				t.Errorf("status = %d, want %d (body: %s)", w.Code, tt.wantStatus, w.Body.String())
			}
			if issued != tt.wantIssued {
				t.Errorf("token issued = %v, want %v", issued, tt.wantIssued)
			}
		})
	}
}

func assertLatestFirst(t *testing.T, app dto.MicroAppResponse) {
	t.Helper()
	if len(app.Versions) != 3 {
		t.Fatalf("got %d versions, want 3", len(app.Versions))
	}
	for i, want := range []int{10, 9, 1} {
		if app.Versions[i].Build != want {
			t.Errorf("versions[%d].Build = %d, want %d", i, app.Versions[i].Build, want)
		}
	}
}

func TestMicroApps_ReturnLatestVersionFirst(t *testing.T) {
	h := NewMicroAppHandler(setupTestDB(t))

	t.Run("GetAll", func(t *testing.T) {
		w := httptest.NewRecorder()
		h.GetAll(w, requestAs(http.MethodGet, "", "hr"))
		var apps []dto.MicroAppResponse
		if err := json.NewDecoder(w.Body).Decode(&apps); err != nil || len(apps) != 1 {
			t.Fatalf("unexpected response: status %d, apps %v, error %v", w.Code, apps, err)
		}
		assertLatestFirst(t, apps[0])
	})

	t.Run("GetByID", func(t *testing.T) {
		router := chi.NewRouter()
		router.Get("/{appID}", h.GetByID)
		r := requestAs(http.MethodGet, "", "hr")
		r.URL.Path = "/payroll"
		w := httptest.NewRecorder()
		router.ServeHTTP(w, r)
		var app dto.MicroAppResponse
		if err := json.NewDecoder(w.Body).Decode(&app); err != nil {
			t.Fatalf("unexpected response: status %d, error %v", w.Code, err)
		}
		assertLatestFirst(t, app)
	})
}
