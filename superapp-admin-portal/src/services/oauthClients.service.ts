/**
 * OAuth Clients Service
 * Manages the OAuth clients that micro app backends use to get tokens
 */

import { apiService } from "./api.service";

export interface OAuthClient {
  id: number;
  client_id: string;
  name: string;
  scopes: string;
  is_active: boolean;
}

/** The server returns a secret only once: when it is generated */
export interface OAuthClientSecret {
  client_id: string;
  client_secret: string;
}

class OAuthClientsService {
  private readonly BASE_PATH = "/oauth-clients";

  async getAll(): Promise<OAuthClient[]> {
    return apiService.get<OAuthClient[]>(this.BASE_PATH);
  }

  async create(client: Pick<OAuthClient, "client_id" | "name" | "scopes">): Promise<OAuthClientSecret> {
    return apiService.post<OAuthClientSecret>(this.BASE_PATH, client);
  }

  async update({ id, name, scopes, is_active }: OAuthClient): Promise<void> {
    await apiService.put(`${this.BASE_PATH}/${id}`, { name, scopes, is_active });
  }

  /** Replaces the secret. The previous one stops working. */
  async regenerateSecret(id: number): Promise<OAuthClientSecret> {
    return apiService.post<OAuthClientSecret>(`${this.BASE_PATH}/${id}/secret`);
  }

  async delete(id: number): Promise<void> {
    await apiService.delete(`${this.BASE_PATH}/${id}`);
  }
}

export const oauthClientsService = new OAuthClientsService();
