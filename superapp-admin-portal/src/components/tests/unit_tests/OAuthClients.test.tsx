import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import OAuthClients from "../../../pages/OAuthClients";
import { NotificationProvider } from "../../../context";
import { apiService } from "../../../services";

const news = { id: 3, client_id: "microapp-news", name: "News", scopes: "read, notifications:send", is_active: true };

describe("OAuthClients", () => {
  const originalFetch = global.fetch;
  let requests: string[];

  // Mocks fetch and not the service, so that the handling of each status code is tested as well
  const respond = (responses: Record<string, { status: number; body?: unknown }>) => {
    global.fetch = jest.fn(async (url: string, options: RequestInit) => {
      const key = `${options.method} ${url.slice(url.indexOf("/oauth-clients"))}`;
      requests.push(options.body ? `${key} ${options.body}` : key);
      const { status, body } = responses[key];
      return {
        status,
        ok: status < 400,
        headers: { get: () => (body ? "application/json" : null) },
        json: async () => body,
        text: async () => JSON.stringify(body),
      };
    }) as unknown as typeof fetch;
  };
  const show = () =>
    render(
      <NotificationProvider>
        <OAuthClients />
      </NotificationProvider>,
    );

  beforeEach(() => {
    requests = [];
    apiService.setTokenGetter(async () => "token");
    jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("lists the clients with their scopes", async () => {
    respond({ "GET /oauth-clients": { status: 200, body: [news] } });
    show();
    expect(await screen.findByText("microapp-news")).toBeInTheDocument();
    expect(screen.getByText("read")).toBeInTheDocument();
    expect(screen.getByText("notifications:send")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("creates a client and shows its secret until it is saved", async () => {
    const user = userEvent.setup();
    respond({
      "GET /oauth-clients": { status: 200, body: [] },
      "POST /oauth-clients": { status: 201, body: { client_id: "microapp-news", client_secret: "s3cret" } },
    });
    show();
    await screen.findByText(/No OAuth clients yet/);
    await user.click(screen.getByRole("button", { name: "Add Client" }));
    await user.type(screen.getByLabelText(/Client ID/), "micro app");
    await user.type(screen.getByLabelText(/Name/), "News");
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText(/cannot contain spaces/)).toBeInTheDocument();
    expect(requests).toEqual(["GET /oauth-clients"]);

    await user.clear(screen.getByLabelText(/Client ID/));
    await user.type(screen.getByLabelText(/Client ID/), " microapp-news ");
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByDisplayValue("s3cret")).toBeInTheDocument();
    expect(requests[1]).toBe('POST /oauth-clients {"client_id":"microapp-news","name":"News","scopes":""}');

    await user.keyboard("{Escape}");
    expect(screen.getByDisplayValue("s3cret")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "I have saved it" }));
    await waitFor(() => expect(screen.queryByDisplayValue("s3cret")).not.toBeInTheDocument());
  });

  it("deactivates a client", async () => {
    const user = userEvent.setup();
    respond({
      "GET /oauth-clients": { status: 200, body: [news] },
      "PUT /oauth-clients/3": { status: 200, body: news },
    });
    show();
    await user.click(await screen.findByRole("button", { name: "Edit News" }));
    expect(screen.getByLabelText(/Client ID/)).toBeDisabled();
    await user.click(screen.getByLabelText(/^Active/));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(requests[1]).toBe(
        'PUT /oauth-clients/3 {"name":"News","scopes":"read, notifications:send","is_active":false}',
      ),
    );
  });

  it("asks before it regenerates a secret or deletes a client", async () => {
    const user = userEvent.setup();
    respond({
      "GET /oauth-clients": { status: 200, body: [news] },
      "POST /oauth-clients/3/secret": { status: 200, body: { client_id: "microapp-news", client_secret: "n3w" } },
      "DELETE /oauth-clients/3": { status: 404, body: { message: "client not found" } },
    });
    show();
    await user.click(await screen.findByRole("button", { name: "Regenerate secret of News" }));
    expect(requests).toHaveLength(1);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Regenerate" }));
    expect(await screen.findByDisplayValue("n3w")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "I have saved it" }));

    await user.click(await screen.findByRole("button", { name: "Delete News" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("client not found")).toBeInTheDocument();
    expect(requests).toContain("DELETE /oauth-clients/3");
  });

  it("shows a forbidden state to users who are not admins", async () => {
    respond({ "GET /oauth-clients": { status: 403 } });
    show();
    expect(await screen.findByTestId("forbidden-state")).toBeInTheDocument();
  });
});
