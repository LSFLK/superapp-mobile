#!/bin/sh
# Fills in envoy.yaml from environment variables and starts Envoy.
set -eu

: "${EXTERNAL_IDP_JWKS_URL:?is required}"
: "${EXTERNAL_IDP_ISSUER:?is required}"
INTERNAL_IDP_ISSUER="${INTERNAL_IDP_ISSUER:-superapp}"
INTERNAL_IDP_AUDIENCE="${INTERNAL_IDP_AUDIENCE:-superapp-api}"
CORS_ALLOWED_ORIGIN="${CORS_ALLOWED_ORIGIN:-http://localhost:8080}"

# Splits host:port into $host and $port. $2 is the port to use when there is none.
split_address() {
  host="${1%%:*}"
  case "$1" in
    *:*) port="${1##*:}" ;;
    *) port="$2" ;;
  esac
}

split_address "${CORE_SERVICE_ADDRESS:-core-service:9090}" 9090
core_host="$host" core_port="$port"
split_address "${TOKEN_SERVICE_ADDRESS:-token-service:8081}" 8081
token_host="$host" token_port="$port"

rest="${EXTERNAL_IDP_JWKS_URL#*://}"
case "$EXTERNAL_IDP_JWKS_URL" in
  https://*) split_address "${rest%%/*}" 443; tls_filter="" ;;
  http://*) split_address "${rest%%/*}" 80; tls_filter="/# TLS start/,/# TLS end/d" ;;
  *) echo "EXTERNAL_IDP_JWKS_URL must start with http:// or https://" >&2; exit 1 ;;
esac

# Escapes the characters that are special in the replacement part of sed
escape() {
  printf '%s' "$1" | sed 's/[&|\\]/\\&/g'
}

config="${ENVOY_CONFIG_OUTPUT:-/tmp/envoy.yaml}"
sed \
  -e "$tls_filter" \
  -e "s|{{EXTERNAL_IDP_JWKS_URL}}|$(escape "$EXTERNAL_IDP_JWKS_URL")|" \
  -e "s|{{EXTERNAL_IDP_ISSUER}}|$(escape "$EXTERNAL_IDP_ISSUER")|" \
  -e "s|{{EXTERNAL_IDP_HOST}}|$(escape "$host")|" \
  -e "s|{{EXTERNAL_IDP_PORT}}|$port|" \
  -e "s|{{INTERNAL_IDP_ISSUER}}|$(escape "$INTERNAL_IDP_ISSUER")|" \
  -e "s|{{INTERNAL_IDP_AUDIENCE}}|$(escape "$INTERNAL_IDP_AUDIENCE")|" \
  -e "s|{{CORS_ALLOWED_ORIGIN}}|$(escape "$CORS_ALLOWED_ORIGIN")|" \
  -e "s|{{CORE_HOST}}|$(escape "$core_host")|" \
  -e "s|{{CORE_PORT}}|$core_port|" \
  -e "s|{{TOKEN_HOST}}|$(escape "$token_host")|" \
  -e "s|{{TOKEN_PORT}}|$token_port|" \
  -e "s|{{GATEWAY_PORT}}|${GATEWAY_PORT:-9090}|" \
  "$(dirname "$0")/envoy.yaml" > "$config"

exec envoy -c "$config" "$@"
