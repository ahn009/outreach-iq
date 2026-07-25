import { describe, expect, it } from "vitest";

import {
  changePasswordSchema,
  loginSchema,
  profileUpdateSchema,
  registrationSchema,
} from "../src/modules/authentication/authentication.schemas.js";

describe("authentication input schemas", () => {
  it("normalizes registration and login email addresses", () => {
    expect(
      registrationSchema.parse({
        email: "USER@Example.COM",
        name: "  User Name ",
        organizationName: "  Example Org ",
        password: "correct-horse-battery-staple",
      }),
    ).toMatchObject({
      email: "user@example.com",
      name: "User Name",
      organizationName: "Example Org",
      workspaceName: "Default Workspace",
    });

    expect(
      loginSchema.parse({
        email: "USER@Example.COM",
        password: "correct-horse-battery-staple",
      }),
    ).toMatchObject({
      email: "user@example.com",
      rememberMe: false,
    });
  });

  it("rejects weak and unchanged passwords", () => {
    expect(() =>
      loginSchema.parse({
        email: "user@example.com",
        password: "short",
      }),
    ).toThrow();
    expect(() =>
      changePasswordSchema.parse({
        currentPassword: "correct-horse-battery-staple",
        newPassword: "correct-horse-battery-staple",
      }),
    ).toThrow();
  });

  it("requires at least one profile change", () => {
    expect(() => profileUpdateSchema.parse({})).toThrow();
    expect(profileUpdateSchema.parse({ image: null })).toEqual({
      image: null,
    });
  });
});
