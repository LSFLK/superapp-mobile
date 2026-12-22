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
	"io"
	"log/slog"
	"net/http"

	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/auth"
	"github.com/opensuperapp/opensuperapp/backend-services/core/internal/config"

	"github.com/go-chi/chi/v5"
)

const (
	urlParamClientID        = "id"
	cacheControlNoStore     = "no-store"
	errOAuthClientsNotReady = "failed to reach the token service"
)

// OAuthClientHandler lets admins manage the OAuth2 clients of the token service,
// which has no user authentication of its own.
type OAuthClientHandler struct {
	clientsURL string
	httpClient *http.Client
}

func NewOAuthClientHandler(cfg *config.Config) *OAuthClientHandler {
	return &OAuthClientHandler{
		clientsURL: cfg.InternalIdPBaseURL + "/oauth/clients",
		httpClient: &http.Client{Timeout: defaultHTTPTimeout},
	}
}

// Clients handles listing and creating clients
func (h *OAuthClientHandler) Clients(w http.ResponseWriter, r *http.Request) {
	h.forward(w, r, h.clientsURL)
}

// Client handles updating and deleting a client
func (h *OAuthClientHandler) Client(w http.ResponseWriter, r *http.Request) {
	h.forward(w, r, h.clientsURL+"/"+chi.URLParam(r, urlParamClientID))
}

// RegenerateSecret handles replacing the secret of a client
func (h *OAuthClientHandler) RegenerateSecret(w http.ResponseWriter, r *http.Request) {
	h.forward(w, r, h.clientsURL+"/"+chi.URLParam(r, urlParamClientID)+"/secret")
}

// forward sends the request to the token service and returns its response
func (h *OAuthClientHandler) forward(w http.ResponseWriter, r *http.Request, url string) {
	userInfo, ok := auth.GetUserInfo(r.Context())
	if !ok {
		http.Error(w, errUserInfoNotFound, http.StatusUnauthorized)
		return
	}
	limitRequestBody(w, r, 0)

	// A new request, so that the user's token is not passed on
	req, err := http.NewRequestWithContext(r.Context(), r.Method, url, r.Body)
	if err != nil {
		slog.Error(errFailedToCreateRequest, "error", err)
		writeMessage(w, http.StatusInternalServerError, errServerError)
		return
	}
	req.Header.Set(headerContentType, contentTypeJSON)
	resp, err := h.httpClient.Do(req)
	if err != nil {
		slog.Error(errFailedToCallIDP, "error", err)
		writeMessage(w, http.StatusBadGateway, errOAuthClientsNotReady)
		return
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, IdPResponseBodyLimit))
	if err != nil {
		slog.Error("Failed to read IDP response", "error", err)
		writeMessage(w, http.StatusBadGateway, errOAuthClientsNotReady)
		return
	}

	if resp.StatusCode >= http.StatusBadRequest {
		var idpError struct {
			Description string `json:"error_description"`
		}
		if json.Unmarshal(body, &idpError) != nil || idpError.Description == "" {
			idpError.Description = errServerError
		}
		slog.Warn("OAuth client request failed", "method", r.Method, "path", r.URL.Path, "user", userInfo.Email, "status", resp.StatusCode)
		writeMessage(w, resp.StatusCode, idpError.Description)
		return
	}
	if r.Method != http.MethodGet {
		slog.Info("OAuth client changed", "method", r.Method, "path", r.URL.Path, "user", userInfo.Email)
	}
	w.Header().Set(headerCacheControl, cacheControlNoStore) // The response may hold a client secret
	if resp.StatusCode != http.StatusNoContent {
		w.Header().Set(headerContentType, contentTypeJSON)
	}
	w.WriteHeader(resp.StatusCode)
	w.Write(body)
}

// writeMessage writes an error in the format the admin portal shows to the user
func writeMessage(w http.ResponseWriter, status int, message string) {
	if err := writeJSON(w, status, map[string]string{"message": message}); err != nil {
		slog.Error(errFailedToWriteResponse, "error", err)
	}
}
