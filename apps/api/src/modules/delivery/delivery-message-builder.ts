import { createHash } from "node:crypto";

import { z } from "zod";

import { ApplicationError } from "../../shared/errors/application-error.js";

const headerValueSchema = z
  .string()
  .trim()
  .min(1)
  .max(998)
  .refine((value) => !/[\r\n]/u.test(value), {
    message: "Email headers cannot contain line breaks.",
  });

const bodySchema = z
  .string()
  .trim()
  .min(1)
  .max(100_000)
  .transform((value) => value.replaceAll("\r\n", "\n").replaceAll("\r", "\n"));

export interface DeliveryMessageBuildInput {
  readonly compliance: {
    readonly companyName: string;
    readonly postalAddress: string;
    readonly unsubscribeText: string;
  };
  readonly content: {
    readonly body: string;
    readonly subject: string;
  };
  readonly deliveryId: string;
  readonly recipientEmail: string;
  readonly recipientName: string | null;
  readonly senderEmail: string;
  readonly signature: string | null;
  readonly unsubscribeUrl: string;
}

export interface BuiltDeliveryMessage {
  readonly bodyHtml: string;
  readonly bodyText: string;
  readonly contentHash: string;
  readonly recipientEmail: string;
  readonly recipientName: string | null;
  readonly stableMessageId: string;
  readonly subject: string;
  readonly unsubscribeUrl: string;
}

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

const toHtmlParagraphs = (value: string): string =>
  value
    .split(/\n{2,}/u)
    .map(
      (paragraph) => `<p>${escapeHtml(paragraph).replaceAll("\n", "<br>")}</p>`,
    )
    .join("");

const senderDomain = (email: string): string => {
  const parsed = z.email().max(320).parse(email).toLowerCase();
  const separator = parsed.lastIndexOf("@");
  const domain = parsed.slice(separator + 1);
  if (domain.length === 0) {
    throw new ApplicationError(
      "SENDER_EMAIL_INVALID",
      "The sender email address is invalid.",
      422,
    );
  }
  return domain;
};

export class DeliveryMessageBuilder {
  public build(input: DeliveryMessageBuildInput): BuiltDeliveryMessage {
    const subject = headerValueSchema.parse(input.content.subject);
    const body = bodySchema.parse(input.content.body);
    const signature =
      input.signature === null ? null : bodySchema.parse(input.signature);
    const unsubscribeUrl = z.url().parse(input.unsubscribeUrl);
    const complianceText = [
      input.compliance.unsubscribeText.trim(),
      input.compliance.companyName.trim(),
      input.compliance.postalAddress.trim(),
      `Unsubscribe: ${unsubscribeUrl}`,
    ].join("\n");
    const bodyText = [body, signature, complianceText]
      .filter((section): section is string => section !== null)
      .join("\n\n");
    const bodyHtml = [
      toHtmlParagraphs(body),
      signature === null ? "" : toHtmlParagraphs(signature),
      `<hr><p>${escapeHtml(input.compliance.unsubscribeText)}<br>${escapeHtml(
        input.compliance.companyName,
      )}<br>${escapeHtml(input.compliance.postalAddress)}<br><a href="${escapeHtml(
        unsubscribeUrl,
      )}">Unsubscribe</a></p>`,
    ].join("");
    const stableMessageId = `<${input.deliveryId}@${senderDomain(
      input.senderEmail,
    )}>`;
    const contentHash = createHash("sha256")
      .update(
        JSON.stringify({
          bodyHtml,
          bodyText,
          recipientEmail: input.recipientEmail.toLowerCase(),
          stableMessageId,
          subject,
        }),
        "utf8",
      )
      .digest("hex");
    return {
      bodyHtml,
      bodyText,
      contentHash,
      recipientEmail: input.recipientEmail.toLowerCase(),
      recipientName: input.recipientName,
      stableMessageId,
      subject,
      unsubscribeUrl,
    };
  }
}
