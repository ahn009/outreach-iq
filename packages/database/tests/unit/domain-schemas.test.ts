import { describe, expect, it } from "vitest";

import {
  createAuditLogSchema,
  createOrganizationSchema,
  createSessionSchema,
  createSettingSchema,
  createUserSchema,
} from "../../src/domain/index.js";

describe("database domain schemas", () => {
  it("normalizes user email and applies safe defaults", () => {
    expect(
      createUserSchema.parse({
        email: "  OWNER@EXAMPLE.COM ",
        name: "Owner",
      }),
    ).toEqual({
      email: "owner@example.com",
      emailVerified: false,
      image: null,
      name: "Owner",
    });
  });

  it("applies organization plan and metadata defaults", () => {
    expect(
      createOrganizationSchema.parse({
        name: "Outreach IQ",
        slug: "outreach-iq",
      }),
    ).toMatchObject({
      logo: null,
      metadata: {},
      plan: "starter",
    });
  });

  it("rejects invalid setting keys", () => {
    expect(() =>
      createSettingSchema.parse({
        key: "Invalid Setting",
        organizationId: "d5b235dc-baf9-4c7f-917d-ebca20fb5776",
        value: true,
      }),
    ).toThrow();
  });

  it("requires audit metadata to be an object", () => {
    expect(() =>
      createAuditLogSchema.parse({
        action: "organization.created",
        entityType: "organization",
        metadata: ["not", "an", "object"],
        organizationId: "d5b235dc-baf9-4c7f-917d-ebca20fb5776",
      }),
    ).toThrow();
  });

  it("rejects short session tokens", () => {
    expect(() =>
      createSessionSchema.parse({
        expiresAt: new Date(Date.now() + 60_000),
        token: "too-short",
        userId: "d5b235dc-baf9-4c7f-917d-ebca20fb5776",
      }),
    ).toThrow();
  });

  it("rejects a workspace session without organization context", () => {
    expect(() =>
      createSessionSchema.parse({
        activeWorkspaceId: "d5b235dc-baf9-4c7f-917d-ebca20fb5776",
        expiresAt: new Date(Date.now() + 60_000),
        token: "a".repeat(64),
        userId: "f419dd79-156a-4b9d-b230-ef86e012db85",
      }),
    ).toThrow();
  });
});
