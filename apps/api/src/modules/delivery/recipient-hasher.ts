import { createHmac } from "node:crypto";

import { z } from "zod";

const recipientEmailSchema = z
  .email()
  .max(320)
  .transform((value) => value.trim().toLowerCase());

export class RecipientHasher {
  public constructor(private readonly secret: string) {
    if (secret.length < 32) {
      throw new Error("The delivery suppression hash secret is too short.");
    }
  }

  public hash(email: string): string {
    return createHmac("sha256", this.secret)
      .update(this.normalize(email), "utf8")
      .digest("hex");
  }

  public normalize(email: string): string {
    return recipientEmailSchema.parse(email);
  }
}
