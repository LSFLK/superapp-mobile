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
package services

// MockUserTokenValidator stands in for the External IDP validator in local development.
// It verifies tokens issued by the local token service and fills in the user claims
// those tokens do not carry.
type MockUserTokenValidator struct {
	TokenValidator
	email  string
	groups []string
}

// NewMockUserTokenValidator creates a MockUserTokenValidator that trusts the internal IDP.
func NewMockUserTokenValidator(idpBaseURL, issuer, email string, groups []string) (TokenValidator, error) {
	// The audience is not checked because it differs between service and user tokens
	validator, err := NewTokenValidator(idpBaseURL, issuer, "")
	if err != nil {
		return nil, err
	}
	return &MockUserTokenValidator{TokenValidator: validator, email: email, groups: groups}, nil
}

// ValidateToken verifies the token and adds the dev email and groups when they are missing.
func (v *MockUserTokenValidator) ValidateToken(tokenString string) (*TokenClaims, error) {
	claims, err := v.TokenValidator.ValidateToken(tokenString)
	if err != nil {
		return nil, err
	}
	if claims.Email == "" {
		claims.Email = v.email
	}
	if len(claims.Groups) == 0 {
		claims.Groups = v.groups
	}
	return claims, nil
}
