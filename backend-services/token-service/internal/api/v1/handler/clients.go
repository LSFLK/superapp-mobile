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
	"errors"
	"log/slog"
	"net/http"
	"unicode/utf8"

	"github.com/opensuperapp/opensuperapp/backend-services/token-service/internal/models"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"
)

const (
	urlParamID = "id"

	errNotFound = "not_found"

	// Column sizes of the o_auth2_clients table
	maxClientIDLength = 255
	maxNameLength     = 255
	maxScopesLength   = 1024
)

type UpdateClientRequest struct {
	Name     string `json:"name"`
	Scopes   string `json:"scopes"`
	IsActive *bool  `json:"is_active"` // Pointer, so that leaving it out is an error and not "inactive"
}

type RegenerateSecretResponse struct {
	ClientID     string `json:"client_id"`
	ClientSecret string `json:"client_secret"` // Plain text secret (only returned once)
}

// ListClients returns all OAuth2 clients, without their secrets
func (h *OAuthHandler) ListClients(w http.ResponseWriter, r *http.Request) {
	clients := []models.OAuth2Client{}
	if err := h.db.Order("client_id").Find(&clients).Error; err != nil {
		slog.Error("Failed to list OAuth2 clients", "error", err)
		writeError(w, http.StatusInternalServerError, errServerError, "failed to list clients")
		return
	}
	writeJSON(w, http.StatusOK, clients)
}

// UpdateClient changes the name, scopes and status of an OAuth2 client.
// An inactive client cannot get new tokens. Tokens it already has stay valid until they expire.
func (h *OAuthHandler) UpdateClient(w http.ResponseWriter, r *http.Request) {
	limitRequestBody(w, r, 0)

	var req UpdateClientRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, errInvalidRequest, "invalid request body")
		return
	}
	if req.Name == "" {
		writeError(w, http.StatusBadRequest, errInvalidRequest, "name is required")
		return
	}
	if req.IsActive == nil {
		writeError(w, http.StatusBadRequest, errInvalidRequest, "is_active is required")
		return
	}
	if !checkLengths(w, "", req.Name, req.Scopes) {
		return
	}

	client, ok := h.findClient(w, r)
	if !ok {
		return
	}
	client.Name = req.Name
	client.Scopes = req.Scopes
	client.IsActive = *req.IsActive
	if err := h.db.Model(client).Select("Name", "Scopes", "IsActive").Updates(client).Error; err != nil {
		slog.Error("Failed to update OAuth2 client", "error", err, "client_id", client.ClientID)
		writeError(w, http.StatusInternalServerError, errServerError, "failed to update client")
		return
	}

	slog.Info("OAuth2 client updated", "client_id", client.ClientID, "is_active", client.IsActive)
	writeJSON(w, http.StatusOK, client)
}

// RegenerateSecret replaces the secret of an OAuth2 client. The previous secret stops working.
func (h *OAuthHandler) RegenerateSecret(w http.ResponseWriter, r *http.Request) {
	client, ok := h.findClient(w, r)
	if !ok {
		return
	}

	clientSecret, err := generateSecureSecret(32)
	if err != nil {
		slog.Error("Failed to generate client secret", "error", err)
		writeError(w, http.StatusInternalServerError, errServerError, "failed to generate client secret")
		return
	}
	hashedSecret, err := hashSecret(clientSecret)
	if err != nil {
		slog.Error("Failed to hash client secret", "error", err)
		writeError(w, http.StatusInternalServerError, errServerError, "failed to hash client secret")
		return
	}
	if err := h.db.Model(client).Update("client_secret", hashedSecret).Error; err != nil {
		slog.Error("Failed to save client secret", "error", err, "client_id", client.ClientID)
		writeError(w, http.StatusInternalServerError, errServerError, "failed to save client secret")
		return
	}

	slog.Info("OAuth2 client secret regenerated", "client_id", client.ClientID)
	writeJSON(w, http.StatusOK, RegenerateSecretResponse{ClientID: client.ClientID, ClientSecret: clientSecret})
}

// DeleteClient permanently removes an OAuth2 client.
// A soft-deleted row would keep its unique client_id, which could then never be used again.
func (h *OAuthHandler) DeleteClient(w http.ResponseWriter, r *http.Request) {
	client, ok := h.findClient(w, r)
	if !ok {
		return
	}
	if err := h.db.Unscoped().Delete(client).Error; err != nil {
		slog.Error("Failed to delete OAuth2 client", "error", err, "client_id", client.ClientID)
		writeError(w, http.StatusInternalServerError, errServerError, "failed to delete client")
		return
	}

	slog.Info("OAuth2 client deleted", "client_id", client.ClientID)
	w.WriteHeader(http.StatusNoContent)
}

// checkLengths writes an error response and returns false if a value does not fit in its database column
func checkLengths(w http.ResponseWriter, clientID, name, scopes string) bool {
	switch {
	case utf8.RuneCountInString(clientID) > maxClientIDLength:
		writeError(w, http.StatusBadRequest, errInvalidRequest, "client_id is too long")
	case utf8.RuneCountInString(name) > maxNameLength:
		writeError(w, http.StatusBadRequest, errInvalidRequest, "name is too long")
	case utf8.RuneCountInString(scopes) > maxScopesLength:
		writeError(w, http.StatusBadRequest, errInvalidRequest, "scopes are too long")
	default:
		return true
	}
	return false
}

// findClient loads the client in the URL. If it cannot, it writes the error response and returns false.
func (h *OAuthHandler) findClient(w http.ResponseWriter, r *http.Request) (*models.OAuth2Client, bool) {
	var client models.OAuth2Client
	if err := h.db.Where("id = ?", chi.URLParam(r, urlParamID)).First(&client).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			writeError(w, http.StatusNotFound, errNotFound, "client not found")
		} else {
			slog.Error("Failed to fetch OAuth2 client", "error", err)
			writeError(w, http.StatusInternalServerError, errServerError, "failed to fetch client")
		}
		return nil, false
	}
	return &client, true
}
