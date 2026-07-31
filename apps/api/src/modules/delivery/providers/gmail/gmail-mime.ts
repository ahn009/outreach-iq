import { createHash } from "node:crypto";

import { z } from "zod";

import type { ProviderMessage } from "../email-provider.js";

const safeHeaderSchema = z
  .string()
  .trim()
  .min(1)
  .max(998)
  .refine((value) => !/[\r\n]/u.test(value));

const encodeWord = (value: string): string =>
  /^[\x20-\x7E]*$/u.test(value)
    ? value
    : `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;

const quoteDisplayName = (value: string): string => {
  const encoded = encodeWord(safeHeaderSchema.parse(value));
  if (encoded.startsWith("=?UTF-8?B?")) {
    return encoded;
  }
  return `"${encoded.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
};

const address = (name: string | null, email: string): string => {
  const parsedEmail = z.email().max(320).parse(email);
  return name === null
    ? parsedEmail
    : `${quoteDisplayName(name)} <${parsedEmail}>`;
};

const wrapBase64 = (value: string): string =>
  Buffer.from(value, "utf8")
    .toString("base64")
    .match(/.{1,76}/gu)
    ?.join("\r\n") ?? "";

export const buildGmailMimeMessage = (message: ProviderMessage): string => {
  const boundary = `outreach-iq-${createHash("sha256")
    .update(message.deliveryId, "utf8")
    .digest("hex")
    .slice(0, 32)}`;
  const subject = encodeWord(safeHeaderSchema.parse(message.subject));
  const unsubscribeUrl = z.url().parse(message.unsubscribeUrl);
  return [
    `From: ${address(message.senderDisplayName, message.senderEmail)}`,
    `To: ${address(message.recipientName, message.recipientEmail)}`,
    `Subject: ${subject}`,
    `Message-ID: ${safeHeaderSchema.parse(message.stableMessageId)}`,
    `X-OutreachIQ-Delivery-ID: ${safeHeaderSchema.parse(message.deliveryId)}`,
    `List-Unsubscribe: <${unsubscribeUrl}>`,
    "List-Unsubscribe-Post: List-Unsubscribe=One-Click",
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(message.bodyText),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(message.bodyHtml),
    `--${boundary}--`,
    "",
  ].join("\r\n");
};
