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
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/auth"
	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/config"
)

func TestOAuthClientRoutes(t *testing.T) {
	var received []string
	tokenService := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "" {
			t.Error("The user's token must not reach the token service")
		}
		body, _ := io.ReadAll(r.Body)
		received = append(received, r.Method+" "+r.URL.Path+" "+string(body))
		switch {
		case r.Method == http.MethodDelete:
			w.WriteHeader(http.StatusNoContent)
		case r.Method == http.MethodPut:
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte(`{"error":"not_found","error_description":"client not found"}`))
		default:
			w.WriteHeader(http.StatusCreated)
			w.Write([]byte(`{"client_secret":"s"}`))
		}
	}))
	defer tokenService.Close()
	routes := oauthClientRoutes(&config.Config{InternalIdPBaseURL: tokenService.URL})

	send := func(method, path, body, group string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer user-token")
		w := httptest.NewRecorder()
		routes.ServeHTTP(w, auth.SetUserInfo(r, &auth.CustomJwtPayload{Email: "user@example.com", Groups: []string{group}}))
		return w
	}
	tests := []struct {
		method, path, body string
		forwarded          string
		status             int
		response           string
	}{
		{http.MethodGet, "/", "", "GET /oauth/clients ", http.StatusCreated, `{"client_secret":"s"}`},
		{http.MethodPost, "/", `{"name":"n"}`, `POST /oauth/clients {"name":"n"}`, http.StatusCreated, `{"client_secret":"s"}`},
		{http.MethodPost, "/7/secret", "", "POST /oauth/clients/7/secret ", http.StatusCreated, `{"client_secret":"s"}`},
		{http.MethodPut, "/7", `{}`, "PUT /oauth/clients/7 {}", http.StatusNotFound, `{"message":"client not found"}`},
		{http.MethodDelete, "/7", "", "DELETE /oauth/clients/7 ", http.StatusNoContent, ""},
	}
	for _, test := range tests {
		t.Run(test.method+test.path, func(t *testing.T) {
			received = nil
			if w := send(test.method, test.path, test.body, "user"); w.Code != http.StatusForbidden || received != nil {
				t.Errorf("Expected non-admins to be refused, got %d", w.Code)
			}
			w := send(test.method, test.path, test.body, "superapp-admin")
			if len(received) != 1 || received[0] != test.forwarded {
				t.Errorf("Expected %q to be forwarded, got %q", test.forwarded, received)
			}
			if w.Code != test.status || strings.TrimSpace(w.Body.String()) != test.response {
				t.Errorf("Expected %d %s, got %d %s", test.status, test.response, w.Code, w.Body.String())
			}
		})
	}

	tokenService.Close()
	if w := send(http.MethodGet, "/", "", "admin"); w.Code != http.StatusBadGateway {
		t.Errorf("Expected 502 when the token service is down, got %d", w.Code)
	}
}
