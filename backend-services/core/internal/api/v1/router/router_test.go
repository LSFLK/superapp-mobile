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
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/auth"
	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/services"

	"github.com/golang-jwt/jwt/v4"
)

// stubValidator accepts the token "valid" and returns the configured scope claim.
type stubValidator struct{ scope string }

func (v stubValidator) ValidateToken(token string) (*services.TokenClaims, error) {
	if token != "valid" {
		return nil, errors.New("invalid token")
	}
	return &services.TokenClaims{
		RegisteredClaims: jwt.RegisteredClaims{Subject: "microapp-news"},
		Scopes:           v.scope,
	}, nil
}

func (v stubValidator) GetJWKS() (json.RawMessage, error) { return nil, nil }

func TestSendNotification_RequiresScope(t *testing.T) {
	// No FCM service is configured, so a request that reaches the handler returns 503.
	const reachedHandler = http.StatusServiceUnavailable

	tests := []struct {
		name  string
		token string
		scope string
		want  int
	}{
		{"required scope only", "valid", "notifications:send", reachedHandler},
		{"space-separated scopes", "valid", "read notifications:send", reachedHandler},
		{"comma-separated scopes", "valid", "read, notifications:send,write", reachedHandler},
		{"other scope", "valid", "read", http.StatusForbidden},
		{"no scopes", "valid", "", http.StatusForbidden},
		{"partial match", "valid", "notifications:send:test notifications", http.StatusForbidden},
		{"invalid token", "invalid", "notifications:send", http.StatusUnauthorized},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h := auth.ServiceOAuthMiddleware(stubValidator{tt.scope})(NewServiceRouter(nil, nil))
			r := httptest.NewRequest(http.MethodPost, "/notifications/send", strings.NewReader("{}"))
			r.Header.Set("Authorization", "Bearer "+tt.token)
			r.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != tt.want {
				t.Errorf("status = %d, want %d (body: %s)", w.Code, tt.want, w.Body.String())
			}
		})
	}
}
