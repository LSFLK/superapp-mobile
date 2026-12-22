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
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/opensuperapp/opensuperapp/backend-services/token-service/internal/models"
	"github.com/opensuperapp/opensuperapp/backend-services/token-service/internal/services"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func TestManageClients(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "test.db")), &gorm.Config{})
	if err != nil {
		t.Fatalf("Failed to open database: %v", err)
	}
	if err := db.AutoMigrate(&models.OAuth2Client{}); err != nil {
		t.Fatalf("Failed to migrate database: %v", err)
	}
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("Failed to generate key: %v", err)
	}
	keysDir := t.TempDir()
	keyPEM := pem.EncodeToMemory(&pem.Block{Type: "RSA PRIVATE KEY", Bytes: x509.MarshalPKCS1PrivateKey(key)})
	if err := os.WriteFile(filepath.Join(keysDir, "test_private.pem"), keyPEM, 0o600); err != nil {
		t.Fatalf("Failed to write key: %v", err)
	}
	tokenService, err := services.NewTokenServiceFromDirectory(keysDir, "test", 3600)
	if err != nil {
		t.Fatalf("Failed to create token service: %v", err)
	}
	routes := NewRouter(db, tokenService)

	send := func(method, path, body string, status int) string {
		t.Helper()
		w := httptest.NewRecorder()
		routes.ServeHTTP(w, httptest.NewRequest(method, path, strings.NewReader(body)))
		if w.Code != status {
			t.Fatalf("%s %s: expected %d, got %d: %s", method, path, status, w.Code, w.Body.String())
		}
		return w.Body.String()
	}
	secretIn := func(body string) string {
		t.Helper()
		var response struct {
			ClientSecret string `json:"client_secret"`
		}
		if err := json.Unmarshal([]byte(body), &response); err != nil || response.ClientSecret == "" {
			t.Fatalf("Expected a client secret in %s", body)
		}
		return response.ClientSecret
	}
	expectToken := func(secret string, status int) {
		t.Helper()
		form := url.Values{"grant_type": {"client_credentials"}, "client_id": {"news"}, "client_secret": {secret}}
		w := httptest.NewRecorder()
		r := httptest.NewRequest(http.MethodPost, "/oauth/token", strings.NewReader(form.Encode()))
		r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		routes.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("Expected token status %d, got %d", status, w.Code)
		}
	}

	if list := send(http.MethodGet, "/oauth/clients", "", http.StatusOK); strings.TrimSpace(list) != "[]" {
		t.Errorf("Expected an empty list, got %s", list)
	}
	create := `{"client_id":"news","name":"News","scopes":"notifications:send"}`
	secret := secretIn(send(http.MethodPost, "/oauth/clients", create, http.StatusCreated))
	expectToken(secret, http.StatusOK)

	list := send(http.MethodGet, "/oauth/clients", "", http.StatusOK)
	if !strings.Contains(list, `"client_id":"news"`) || strings.Contains(list, "secret") {
		t.Errorf("Expected the client without its secret, got %s", list)
	}

	send(http.MethodPost, "/oauth/clients", create, http.StatusConflict)
	send(http.MethodPost, "/oauth/clients", `{"client_id":"long","name":"`+strings.Repeat("n", 256)+`"}`, http.StatusBadRequest)

	// Leaving out is_active must not deactivate the client
	send(http.MethodPut, "/oauth/clients/1", `{"name":"News"}`, http.StatusBadRequest)
	updated := send(http.MethodPut, "/oauth/clients/1", `{"name":"Daily","scopes":"","is_active":false}`, http.StatusOK)
	if !strings.Contains(updated, `"name":"Daily","scopes":"","is_active":false`) {
		t.Errorf("Unexpected client after update: %s", updated)
	}
	expectToken(secret, http.StatusUnauthorized)
	send(http.MethodPut, "/oauth/clients/1", `{"name":"Daily","scopes":"","is_active":true}`, http.StatusOK)
	expectToken(secret, http.StatusOK)

	newSecret := secretIn(send(http.MethodPost, "/oauth/clients/1/secret", "", http.StatusOK))
	expectToken(secret, http.StatusUnauthorized)
	expectToken(newSecret, http.StatusOK)

	send(http.MethodDelete, "/oauth/clients/1", "", http.StatusNoContent)
	expectToken(newSecret, http.StatusUnauthorized)
	send(http.MethodDelete, "/oauth/clients/1", "", http.StatusNotFound)
	send(http.MethodPost, "/oauth/clients", create, http.StatusCreated) // The client_id can be used again
}
