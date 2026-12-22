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
package router

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/api/v1/dto"
	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/auth"
	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/models"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

// newMicroAppRoutes returns the micro app routes with one "payroll" app shared with "hr" and "finance".
func newMicroAppRoutes(t *testing.T) http.Handler {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "test.db")), &gorm.Config{})
	if err != nil {
		t.Fatalf("Failed to open database: %v", err)
	}
	if err := db.AutoMigrate(&models.MicroApp{}, &models.MicroAppVersion{}, &models.MicroAppRole{}, &models.MicroAppConfig{}); err != nil {
		t.Fatalf("Failed to migrate database: %v", err)
	}
	routes := MicroAppRoutes(db)
	if w := send(routes, http.MethodPost, "/", payroll("hr", "finance"), "admin"); w.Code != http.StatusCreated {
		t.Fatalf("Failed to create micro app: %d %s", w.Code, w.Body.String())
	}
	return routes
}

func payroll(roles ...string) string {
	list := make([]string, 0, len(roles))
	for _, role := range roles {
		list = append(list, `{"role":"`+role+`"}`)
	}
	return `{"appId":"payroll","name":"Payroll","roles":[` + strings.Join(list, ",") + `]}`
}

func send(routes http.Handler, method, path, body, group string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	routes.ServeHTTP(w, auth.SetUserInfo(r, &auth.CustomJwtPayload{Email: "user@example.com", Groups: []string{group}}))
	return w
}

func listApps(t *testing.T, routes http.Handler, path, group string) []dto.MicroAppResponse {
	t.Helper()
	w := send(routes, http.MethodGet, path, "", group)
	var apps []dto.MicroAppResponse
	if err := json.Unmarshal(w.Body.Bytes(), &apps); w.Code != http.StatusOK || err != nil {
		t.Fatalf("Failed to list micro apps: %d %s", w.Code, w.Body.String())
	}
	return apps
}

func TestAdminRoutes_CheckGroups(t *testing.T) {
	routes := newMicroAppRoutes(t)
	version := `{"version":"1.0.0","build":1,"downloadUrl":"u"}`

	for group, allowed := range map[string]bool{"admin": true, "superapp-admin": true, "SuperApp-Admin": true, "hr": false, "user": false} {
		for _, request := range []struct{ method, path, body string }{
			{http.MethodGet, "/?scope=all", ""},
			{http.MethodPost, "/", payroll("hr", "finance")},
			{http.MethodPost, "/payroll/versions", version},
			{http.MethodPut, "/deactivate/payroll", ""},
		} {
			w := send(routes, request.method, request.path, request.body, group)
			if allowed && w.Code >= 300 || !allowed && w.Code != http.StatusForbidden {
				t.Errorf("%s %s as %q: unexpected status %d", request.method, request.path, group, w.Code)
			}
		}
	}
}

func TestListMicroApps_ScopeAllIgnoresOwnGroups(t *testing.T) {
	routes := newMicroAppRoutes(t)

	if apps := listApps(t, routes, "/", "admin"); len(apps) != 0 {
		t.Errorf("Expected the default list to follow the admin's own groups, got %d apps", len(apps))
	}
	if apps := listApps(t, routes, "/?scope=all", "admin"); len(apps) != 1 {
		t.Errorf("Expected scope=all to list 1 app, got %d", len(apps))
	}
}

func TestUpsertMicroApp_RemovedRoleLosesAccess(t *testing.T) {
	routes := newMicroAppRoutes(t)
	canOpen := func(group string) bool {
		return send(routes, http.MethodGet, "/payroll", "", group).Code == http.StatusOK
	}
	save := func(body string) []string {
		t.Helper()
		w := send(routes, http.MethodPost, "/", body, "admin")
		var app dto.MicroAppResponse
		if err := json.Unmarshal(w.Body.Bytes(), &app); w.Code != http.StatusCreated || err != nil {
			t.Fatalf("Failed to save micro app: %d %s", w.Code, w.Body.String())
		}
		roles := []string{}
		for _, role := range app.Roles {
			roles = append(roles, role.Role)
		}
		return roles
	}

	if roles := save(payroll("hr")); !slices.Equal(roles, []string{"hr"}) || !canOpen("hr") || canOpen("finance") {
		t.Errorf("Expected only hr to keep access, got %v", roles)
	}
	if save(`{"appId":"payroll","name":"Payroll"}`); !canOpen("hr") {
		t.Error("Expected roles to stay unchanged when they are left out")
	}
	if save(payroll("hr", "finance")); !canOpen("finance") {
		t.Error("Expected a role that is added again to regain access")
	}
}
