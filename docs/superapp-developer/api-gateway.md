# API Gateway

The gateway ([Envoy](https://www.envoyproxy.io/)) is the only public entry point to the backend. It checks user and service tokens, so that requests without a valid token never reach the Core Service.

Location: `backend-services/gateway/`

```mermaid
graph LR
    A[Mobile app] --> G[Gateway :9090]
    B[Admin portal] --> G
    C[MicroApp backend] --> G
    G -->|valid requests| D[Core Service]
    G -.->|public keys| E[External IdP]
    G -.->|public keys| F[Token Service]
    D --> F
```

## What it checks

| Path | Token | Checked against |
|------|-------|-----------------|
| `/api/v1/services/*` | Service token | Token Service keys, issuer and audience |
| `/api/v1/*` | User token | External IdP keys and issuer |
| `/oauth/token`, `/.well-known/jwks.json`, `/public/*`, `/health` | None | - |
| Anything else | - | `404 Not Found` |

Expired tokens are refused as well. The gateway answers `401` in the same format as the Core Service: `{"message": "Jwt is missing"}`.

It also adds the CORS headers that the admin portal needs when it runs on another address.

## The Core Service still checks tokens

The gateway passes the token on, and the Core Service validates it again before it reads the user's email and groups. A request that gets around the gateway is therefore still refused. Checks for admin groups and scopes also stay in the Core Service.

Do not remove the check in the Core Service unless it is impossible to reach the service without the gateway.

## Configuration

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `EXTERNAL_IDP_JWKS_URL` | Yes | - | Public keys of the external IdP |
| `EXTERNAL_IDP_ISSUER` | Yes | - | Must be equal to the `iss` value in user tokens |
| `INTERNAL_IDP_ISSUER` | No | `superapp` | Issuer of service tokens |
| `INTERNAL_IDP_AUDIENCE` | No | `superapp-api` | Audience of service tokens |
| `CORE_SERVICE_ADDRESS` | No | `core-service:9090` | Host and port of the Core Service |
| `TOKEN_SERVICE_ADDRESS` | No | `token-service:8081` | Host and port of the Token Service |
| `CORS_ALLOWED_ORIGIN` | No | `http://localhost:8080` | Address of the admin portal |
| `GATEWAY_PORT` | No | `9090` | Port the gateway listens on |

`EXTERNAL_IDP_AUDIENCE` is checked by the Core Service only.

## Running

`docker compose up --build` starts the gateway on `http://localhost:9090`, the address the Core Service had before. The Core Service itself is no longer published, and the Token Service can be reached from your own machine only.

```bash
curl http://localhost:9090/health
```

In production, publish only the gateway, and put HTTPS in front of it.

## Adding a route

- A new route under `/api/v1/` works without changes and needs a user token. Under `/api/v1/services/` it needs a service token.
- A new public route must be added to `routes` in `envoy.yaml`.

## Key rotation

The gateway keeps public keys for 5 minutes. After adding a new key to the Token Service, wait at least 5 minutes before making it the active key. Otherwise the gateway refuses new service tokens until it has loaded the key.

## Using another gateway

Any gateway works if it applies the rules in [What it checks](#what-it-checks), passes on the `Authorization` header, and cleans the path (`..`, `//`) before it chooses a rule.
