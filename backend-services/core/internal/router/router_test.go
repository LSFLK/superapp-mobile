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
	"encoding/base64"
	"encoding/json"
	"math/big"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/config"
	_ "github.com/opensuperapp/opensuperapp/backend-services/core/plugins"

	"github.com/golang-jwt/jwt/v4"
	"gorm.io/gorm"
)

const externalIssuer = "https://idp.example.com"

type testIDP struct {
	key *rsa.PrivateKey
	url string
}

func newTestIDP(t *testing.T) testIDP {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		json.NewEncoder(w).Encode(map[string]any{"keys": []map[string]string{{
			"kid": "key", "kty": "RSA", "use": "sig",
			"n": base64.RawURLEncoding.EncodeToString(key.N.Bytes()),
			"e": base64.RawURLEncoding.EncodeToString(big.NewInt(int64(key.E)).Bytes()),
		}}})
	}))
	t.Cleanup(server.Close)
	return testIDP{key: key, url: server.URL}
}

func (idp testIDP) token(t *testing.T, claims jwt.MapClaims) string {
	t.Helper()
	if _, ok := claims["exp"]; !ok {
		claims["exp"] = time.Now().Add(time.Hour).Unix()
	}
	token := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
	token.Header["kid"] = "key"
	signed, err := token.SignedString(idp.key)
	if err != nil {
		t.Fatal(err)
	}
	return signed
}

func setEnv(t *testing.T, internal testIDP, appEnv, externalJWKSURL, externalIssuer string) {
	t.Helper()
	for key, value := range map[string]string{
		"APP_ENV": appEnv,
		"DB_USER": "user", "DB_PASSWORD": "password", "DB_HOST": "localhost", "DB_PORT": "3306", "DB_NAME": "db",
		"EXTERNAL_IDP_JWKS_URL": externalJWKSURL, "EXTERNAL_IDP_ISSUER": externalIssuer, "EXTERNAL_IDP_AUDIENCE": "",
		"INTERNAL_IDP_BASE_URL": internal.url, "INTERNAL_IDP_ISSUER": "superapp", "INTERNAL_IDP_AUDIENCE": "superapp-api",
		"DEV_USER_EMAIL": "", "DEV_USER_GROUPS": "",
		"FILE_SERVICE_TYPE": "db", "USER_SERVICE_TYPE": "db", "FILE_SERVICE_BACKEND_BASE_URL": "http://localhost:9090",
		"FIREBASE_CREDENTIALS_PATH": "",
	} {
		t.Setenv(key, value)
	}
}

func startServer() http.Handler {
	return NewRouter(&gorm.DB{}, config.Load())
}

// status calls the admin-only upload route without a file name: 400 means the token was
// accepted with the admin group, 403 without it, and 401 that it was rejected.
func status(server http.Handler, token string) int {
	req := httptest.NewRequest(http.MethodPost, "/api/v1/files", nil)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	server.ServeHTTP(rec, req)
	return rec.Code
}

func expectStatus(t *testing.T, name string, got, want int) {
	t.Helper()
	if got != want {
		t.Errorf("%s: got status %d, want %d", name, got, want)
	}
}

func TestDevModeAcceptsLocalTokens(t *testing.T) {
	internal := newTestIDP(t)

	for name, external := range map[string][2]string{
		"external IDP not configured": {"", ""},
		"external IDP unreachable":    {"http://127.0.0.1:1/jwks", externalIssuer},
	} {
		t.Run(name, func(t *testing.T) {
			setEnv(t, internal, "dev", external[0], external[1])
			server := startServer()

			serviceToken := jwt.MapClaims{"iss": "superapp", "sub": "app", "aud": "superapp-api"}
			userToken := jwt.MapClaims{"iss": "superapp", "sub": "a@example.com", "email": "a@example.com", "aud": "app"}
			expectStatus(t, "service token", status(server, internal.token(t, serviceToken)), http.StatusBadRequest)
			expectStatus(t, "user token", status(server, internal.token(t, userToken)), http.StatusBadRequest)
		})
	}
}

func TestDevModeStillVerifiesTokens(t *testing.T) {
	internal, other := newTestIDP(t), newTestIDP(t)
	setEnv(t, internal, "dev", "", "")
	server := startServer()

	valid := func() jwt.MapClaims { return jwt.MapClaims{"iss": "superapp", "sub": "app"} }
	expired, wrongIssuer := valid(), valid()
	expired["exp"] = time.Now().Add(-time.Hour).Unix()
	wrongIssuer["iss"] = "someone-else"

	expectStatus(t, "no token", status(server, ""), http.StatusUnauthorized)
	expectStatus(t, "wrong key", status(server, other.token(t, valid())), http.StatusUnauthorized)
	expectStatus(t, "expired", status(server, internal.token(t, expired)), http.StatusUnauthorized)
	expectStatus(t, "wrong issuer", status(server, internal.token(t, wrongIssuer)), http.StatusUnauthorized)
}

func TestDevModeUsesConfiguredGroups(t *testing.T) {
	internal := newTestIDP(t)
	setEnv(t, internal, "dev", "", "")
	t.Setenv("DEV_USER_GROUPS", "user, other")
	server := startServer()

	expectStatus(t, "default groups", status(server, internal.token(t, jwt.MapClaims{"iss": "superapp"})), http.StatusForbidden)
	expectStatus(t, "groups in token", status(server, internal.token(t, jwt.MapClaims{"iss": "superapp", "groups": []string{"admin"}})), http.StatusBadRequest)
}

func TestOtherEnvironmentsRequireExternalIDP(t *testing.T) {
	internal, external := newTestIDP(t), newTestIDP(t)

	for _, appEnv := range []string{"", "prod", "DEV", "development"} {
		t.Run("APP_ENV="+appEnv, func(t *testing.T) {
			setEnv(t, internal, appEnv, external.url, externalIssuer)
			server := startServer()

			localToken := internal.token(t, jwt.MapClaims{"iss": "superapp", "aud": "superapp-api", "groups": []string{"admin"}})
			expectStatus(t, "local token", status(server, localToken), http.StatusUnauthorized)

			expectStatus(t, "external token", status(server, external.token(t, jwt.MapClaims{"iss": externalIssuer, "groups": []string{"admin"}})), http.StatusBadRequest)
			// Dev groups must never be added outside dev mode
			expectStatus(t, "external token without groups", status(server, external.token(t, jwt.MapClaims{"iss": externalIssuer})), http.StatusForbidden)

			expectPanic(t, "missing JWKS URL", func() { setEnv(t, internal, appEnv, "", externalIssuer); startServer() })
			expectPanic(t, "missing issuer", func() { setEnv(t, internal, appEnv, external.url, ""); startServer() })
			expectPanic(t, "unreachable IDP", func() { setEnv(t, internal, appEnv, "http://127.0.0.1:1", externalIssuer); startServer() })
		})
	}
}

func expectPanic(t *testing.T, name string, fn func()) {
	t.Helper()
	defer func() {
		if recover() == nil {
			t.Errorf("%s: expected the server not to start", name)
		}
	}()
	fn()
}
