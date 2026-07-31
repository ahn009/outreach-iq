import type {
  Contact,
  DeliveryComplianceProfile,
  EmailDraft,
  EmailDraftVersion,
  SenderIdentity,
} from "@outreach-iq/database";

import { ApplicationError } from "../../shared/errors/application-error.js";

export interface DeliveryComplianceInput {
  readonly contact: Contact;
  readonly draft: EmailDraft;
  readonly draftVersion: EmailDraftVersion;
  readonly profile: DeliveryComplianceProfile | null;
  readonly sender: SenderIdentity | null;
}

export class ComplianceValidator {
  public validate(input: DeliveryComplianceInput): {
    readonly profile: DeliveryComplianceProfile;
    readonly recipientEmail: string;
    readonly sender: SenderIdentity;
  } {
    if (
      input.draft.status !== "approved" ||
      input.draft.currentVersionNumber !== input.draftVersion.versionNumber
    ) {
      throw new ApplicationError(
        "DELIVERY_DRAFT_NOT_APPROVED",
        "Only the current approved immutable draft version can be delivered.",
        422,
      );
    }
    if (
      input.contact.deletedAt !== null ||
      input.contact.status !== "active" ||
      input.contact.email === null ||
      input.contact.normalizedEmail === null
    ) {
      throw new ApplicationError(
        "DELIVERY_RECIPIENT_INVALID",
        "The draft contact must be active and have a valid email address.",
        422,
      );
    }
    if (input.draft.contactId !== input.contact.id) {
      throw new ApplicationError(
        "DELIVERY_RECIPIENT_MISMATCH",
        "The recipient does not belong to the approved draft.",
        409,
      );
    }
    if (
      input.sender === null ||
      input.sender.deletedAt !== null ||
      input.sender.status !== "active" ||
      input.sender.encryptedRefreshToken === null ||
      input.sender.refreshTokenIv === null ||
      input.sender.refreshTokenAuthTag === null ||
      input.sender.credentialKeyVersion === null
    ) {
      throw new ApplicationError(
        "DELIVERY_SENDER_INACTIVE",
        "An active, authorized sender identity is required.",
        422,
      );
    }
    if (input.profile === null || !input.profile.isEnabled) {
      throw new ApplicationError(
        "DELIVERY_COMPLIANCE_PROFILE_REQUIRED",
        "An enabled workspace delivery compliance profile is required.",
        422,
      );
    }
    return {
      profile: input.profile,
      recipientEmail: input.contact.normalizedEmail,
      sender: input.sender,
    };
  }
}
