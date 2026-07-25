import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

export type AuthenticationNotificationKind =
  "email_verification" | "password_reset";

export interface AuthenticationNotification {
  readonly kind: AuthenticationNotificationKind;
  readonly recipient: string;
  readonly url: string;
}

export interface AuthenticationNotificationPort {
  deliver(notification: AuthenticationNotification): Promise<void>;
}

export class DisabledAuthenticationNotification implements AuthenticationNotificationPort {
  public async deliver(
    _notification: AuthenticationNotification,
  ): Promise<void> {}
}

export class FileAuthenticationNotification implements AuthenticationNotificationPort {
  private readonly directory: string;

  public constructor(directory: string) {
    this.directory = resolve(directory);
  }

  public async deliver(
    notification: AuthenticationNotification,
  ): Promise<void> {
    await mkdir(this.directory, {
      mode: 0o700,
      recursive: true,
    });

    const destination = resolve(
      this.directory,
      `${Date.now()}-${randomUUID()}.json`,
    );
    await writeFile(
      destination,
      `${JSON.stringify(
        {
          ...notification,
          createdAt: new Date().toISOString(),
        },
        null,
        2,
      )}\n`,
      {
        encoding: "utf8",
        mode: 0o600,
      },
    );
  }
}
