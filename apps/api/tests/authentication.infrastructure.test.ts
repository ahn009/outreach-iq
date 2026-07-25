import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import type { ServerEnvironment } from "../src/config/environment.js";
import {
  DisabledAuthenticationNotification,
  FileAuthenticationNotification,
} from "../src/modules/authentication/authentication-notification.js";
import { createArgon2idPasswordHasher } from "../src/modules/authentication/password-hasher.js";

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe("authentication infrastructure", () => {
  it("hashes and verifies passwords with Argon2id", async () => {
    const hasher = createArgon2idPasswordHasher({
      ARGON2_MEMORY_COST_KIB: 19_456,
      ARGON2_PARALLELISM: 1,
      ARGON2_TIME_COST: 2,
    } as ServerEnvironment);
    const hash = await hasher.hash("correct-horse-battery-staple");

    expect(hash).toMatch(/^\$argon2id\$/);
    await expect(
      hasher.verify(hash, "correct-horse-battery-staple"),
    ).resolves.toBe(true);
    await expect(hasher.verify(hash, "incorrect-password")).resolves.toBe(
      false,
    );
  });

  it("writes development notifications without logging them", async () => {
    const directory = await mkdtemp(
      join(tmpdir(), "outreach-iq-notifications-"),
    );
    directories.push(directory);
    const notification = {
      kind: "email_verification" as const,
      recipient: "user@example.com",
      url: "http://localhost:3000/verify-email?token=development-token",
    };
    await new FileAuthenticationNotification(directory).deliver(notification);
    await new DisabledAuthenticationNotification().deliver(notification);

    const { readdir } = await import("node:fs/promises");
    const files = await readdir(directory);
    expect(files).toHaveLength(1);
    const content = await readFile(join(directory, files[0] ?? ""), "utf8");
    expect(JSON.parse(content)).toMatchObject(notification);
  });
});
