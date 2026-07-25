import { afterEach, describe, expect, it, vi } from "vitest";

import { createAuthenticationApiClient } from "./authentication-api.js";

const identifier = "30000000-0000-4000-8000-000000000001";
const context = {
  session: {
    expiresAt: "2026-08-26T00:00:00.000Z",
    id: identifier,
  },
  tenant: {
    membershipId: identifier,
    organizationId: identifier,
    organizationName: "Organization",
    organizationSlug: "organization",
    permissions: ["organization.read"],
    roleKey: "owner",
    roleName: "Owner",
    workspaceId: identifier,
    workspaceName: "Workspace",
    workspaceSlug: "workspace",
  },
  user: {
    email: "user@example.com",
    emailVerified: true,
    id: identifier,
    image: null,
    name: "User",
  },
};

const jsonResponse = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    headers: { "content-type": "application/json" },
    status,
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("authentication API client", () => {
  it("calls and validates every authentication contract", async () => {
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      if (url.endsWith("/register")) {
        return Promise.resolve(
          jsonResponse({ data: { status: "verification_required" } }, 201),
        );
      }
      if (url.endsWith("/login") || url.endsWith("/me")) {
        return Promise.resolve(jsonResponse({ data: context }));
      }
      if (url.endsWith("/session")) {
        return Promise.resolve(jsonResponse({ data: context.session }));
      }
      if (url.endsWith("/profile")) {
        return Promise.resolve(jsonResponse({ data: context.user }));
      }
      return Promise.resolve(
        jsonResponse({ data: { message: "Operation completed." } }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = createAuthenticationApiClient(
      "http://localhost:4000/api/v1",
    );

    await expect(
      client.register({
        email: context.user.email,
        name: context.user.name,
        organizationName: context.tenant.organizationName,
        password: "correct-horse-battery-staple",
      }),
    ).resolves.toEqual({ status: "verification_required" });
    await expect(
      client.login({
        email: context.user.email,
        password: "correct-horse-battery-staple",
      }),
    ).resolves.toEqual(context);
    await expect(client.getMe()).resolves.toEqual(context);
    await expect(client.getSession()).resolves.toEqual(context.session);
    await expect(client.updateProfile({ name: "User" })).resolves.toEqual(
      context.user,
    );

    await Promise.all([
      client.changePassword({
        currentPassword: "correct-horse-battery-staple",
        newPassword: "changed-horse-battery-staple",
      }),
      client.forgotPassword(context.user.email),
      client.logout(),
      client.logoutAll(),
      client.resetPassword("token", "changed-horse-battery-staple"),
      client.verifyEmail("token"),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(11);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:4000/api/v1/auth/login",
      expect.objectContaining({
        credentials: "include",
        method: "POST",
      }),
    );
  });

  it("maps standard errors and rejects malformed success responses", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "AUTHENTICATION_FAILED",
              message: "Invalid credentials.",
            },
          },
          401,
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ data: { unexpected: true } }));
    vi.stubGlobal("fetch", fetchMock);
    const client = createAuthenticationApiClient();

    await expect(
      client.login({
        email: context.user.email,
        password: "incorrect-password",
      }),
    ).rejects.toEqual(
      expect.objectContaining({
        apiError: {
          code: "AUTHENTICATION_FAILED",
          message: "Invalid credentials.",
        },
        statusCode: 401,
      }),
    );
    await expect(client.getSession()).rejects.toThrow();
  });
});
