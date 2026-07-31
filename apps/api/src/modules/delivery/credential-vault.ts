import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import type { EncryptedSecret } from "@outreach-iq/database";

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;

export interface CredentialVaultOptions {
  readonly activeKeyVersion: number;
  readonly encodedKeys: string;
}

const parseKeyring = (encodedKeys: string): ReadonlyMap<number, Buffer> => {
  const keys = new Map<number, Buffer>();
  for (const encodedEntry of encodedKeys.split(",")) {
    const entry = encodedEntry.trim();
    const separator = entry.indexOf(":");
    if (separator <= 0 || separator === entry.length - 1) {
      throw new Error(
        "DELIVERY_CREDENTIAL_ENCRYPTION_KEYS must contain version:base64-key entries.",
      );
    }
    const version = Number(entry.slice(0, separator));
    const key = Buffer.from(entry.slice(separator + 1), "base64");
    if (!Number.isSafeInteger(version) || version <= 0) {
      throw new Error("Credential key versions must be positive integers.");
    }
    if (key.byteLength !== KEY_BYTES) {
      throw new Error("Every delivery credential key must be 32 bytes.");
    }
    if (keys.has(version)) {
      throw new Error(`Duplicate delivery credential key version ${version}.`);
    }
    keys.set(version, key);
  }
  if (keys.size === 0) {
    throw new Error("At least one delivery credential key is required.");
  }
  return keys;
};

export class CredentialVault {
  private readonly activeKey: Buffer;
  private readonly keys: ReadonlyMap<number, Buffer>;

  public constructor(private readonly options: CredentialVaultOptions) {
    this.keys = parseKeyring(options.encodedKeys);
    const activeKey = this.keys.get(options.activeKeyVersion);
    if (activeKey === undefined) {
      throw new Error(
        "DELIVERY_CREDENTIAL_ACTIVE_KEY_VERSION is absent from the keyring.",
      );
    }
    this.activeKey = activeKey;
  }

  public decrypt(secret: EncryptedSecret, associatedData: string): string {
    const key = this.keys.get(secret.keyVersion);
    if (key === undefined) {
      throw new Error(
        `Credential key version ${secret.keyVersion} is unavailable.`,
      );
    }
    try {
      const decipher = createDecipheriv(
        ALGORITHM,
        key,
        Buffer.from(secret.iv, "base64"),
      );
      decipher.setAAD(Buffer.from(associatedData, "utf8"));
      decipher.setAuthTag(Buffer.from(secret.authTag, "base64"));
      return Buffer.concat([
        decipher.update(Buffer.from(secret.ciphertext, "base64")),
        decipher.final(),
      ]).toString("utf8");
    } catch {
      throw new Error("Encrypted credential authentication failed.");
    }
  }

  public encrypt(plaintext: string, associatedData: string): EncryptedSecret {
    if (plaintext.length === 0) {
      throw new Error("Empty credentials cannot be encrypted.");
    }
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.activeKey, iv);
    cipher.setAAD(Buffer.from(associatedData, "utf8"));
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, "utf8"),
      cipher.final(),
    ]);
    return {
      authTag: cipher.getAuthTag().toString("base64"),
      ciphertext: ciphertext.toString("base64"),
      iv: iv.toString("base64"),
      keyVersion: this.options.activeKeyVersion,
    };
  }
}
