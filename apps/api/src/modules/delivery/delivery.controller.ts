import type { AiTenantScope } from "@outreach-iq/database";
import type { Request, Response } from "express";

import { ApplicationError } from "../../shared/errors/application-error.js";
import { getRequestMetadata } from "../authentication/authentication.http.js";
import type { AuthenticatedRequestContext } from "../authentication/authentication.types.js";
import type {
  GmailOAuthCompletion,
  GmailAuthorizationResult,
} from "./providers/gmail/gmail-oauth.service.js";
import {
  cancelDeliverySchema,
  complianceProfileSchema,
  deliveryListRequestSchema,
  deliveryParametersSchema,
  expectedVersionRequestSchema,
  gmailOAuthCallbackSchema,
  gmailOAuthStartSchema,
  immediateDeliverySchema,
  scheduledDeliverySchema,
  senderIdentityCreateSchema,
  senderIdentityParametersSchema,
  senderIdentityUpdateSchema,
  suppressionCreateSchema,
  unsubscribeParametersSchema,
  unsubscribeRequestSchema,
  webhookListRequestSchema,
} from "./delivery.schemas.js";
import type { DeliveryService } from "./delivery.service.js";
import type { DeliverySettingsService } from "./delivery-settings.service.js";
import type { DeliveryOperationsService } from "./delivery-operations.service.js";
import type { DeliveryWebhookService } from "./webhook.service.js";
import type { UnsubscribeService } from "./unsubscribe.service.js";

const requireContext = (request: Request): AuthenticatedRequestContext => {
  if (request.authentication === undefined) {
    throw new ApplicationError(
      "AUTHENTICATION_REQUIRED",
      "A valid authenticated session is required.",
      401,
    );
  }
  return request.authentication;
};

const toScope = (context: AuthenticatedRequestContext): AiTenantScope => ({
  organizationId: context.organization.id,
  workspaceId: context.workspace.id,
});

const requireFound = <Value>(
  value: Value | null,
  code: string,
  message: string,
): Value => {
  if (value === null) {
    throw new ApplicationError(code, message, 404);
  }
  return value;
};

export interface GmailOAuthPort {
  completeAuthorization(
    callback: unknown,
    currentUserId: string,
  ): Promise<GmailOAuthCompletion>;
  createAuthorizationUrl(
    scope: AiTenantScope,
    userId: string,
    senderIdentityId: string,
    returnPath: string,
  ): Promise<GmailAuthorizationResult>;
}

export class DeliveryController {
  public constructor(
    private readonly deliveries: DeliveryService,
    private readonly settings: DeliverySettingsService,
    private readonly gmailOAuth: GmailOAuthPort | null,
    private readonly deliveryEnabled: boolean,
    private readonly operations: DeliveryOperationsService,
  ) {}

  public send = async (request: Request, response: Response) => {
    this.assertDeliveryEnabled();
    const context = requireContext(request);
    const input = immediateDeliverySchema.parse(request.body);
    response.status(202).json({
      data: await this.deliveries.plan(
        {
          draftId: input.draftId,
          idempotencyKey: input.idempotencyKey,
          mode: "immediate",
          ...(input.randomDelay === undefined
            ? {}
            : { randomDelay: input.randomDelay }),
          senderIdentityId: input.senderIdentityId,
          timezone: input.timezone,
        },
        context,
        getRequestMetadata(request),
      ),
    });
  };

  public schedule = async (request: Request, response: Response) => {
    this.assertDeliveryEnabled();
    const context = requireContext(request);
    const input = scheduledDeliverySchema.parse(request.body);
    response.status(202).json({
      data: await this.deliveries.plan(
        {
          ...(input.businessHours === undefined
            ? {}
            : { businessHours: input.businessHours }),
          draftId: input.draftId,
          idempotencyKey: input.idempotencyKey,
          mode: input.mode,
          ...(input.randomDelay === undefined
            ? {}
            : { randomDelay: input.randomDelay }),
          requestedFor: input.requestedFor,
          senderIdentityId: input.senderIdentityId,
          timezone: input.timezone,
        },
        context,
        getRequestMetadata(request),
      ),
    });
  };

  public cancel = async (request: Request, response: Response) => {
    const context = requireContext(request);
    const input = cancelDeliverySchema.parse(request.body);
    response.status(200).json({
      data: await this.deliveries.cancel(
        input.id,
        input.expectedVersion,
        context,
        getRequestMetadata(request),
      ),
    });
  };

  public list = async (request: Request, response: Response) => {
    const page = await this.deliveries.list(
      deliveryListRequestSchema.parse(request.query),
      requireContext(request),
    );
    response.status(200).json({
      data: page.items,
      meta: {
        page: page.page,
        pageSize: page.pageSize,
        total: page.total,
        totalPages: page.totalPages,
      },
    });
  };

  public get = async (request: Request, response: Response) => {
    const { id } = deliveryParametersSchema.parse(request.params);
    const delivery = requireFound(
      await this.deliveries.findById(id, requireContext(request)),
      "DELIVERY_NOT_FOUND",
      "The delivery was not found.",
    );
    const message =
      delivery.message === null
        ? null
        : {
            bodyHtml: delivery.message.bodyHtml,
            bodyText: delivery.message.bodyText,
            contentHash: delivery.message.contentHash,
            createdAt: delivery.message.createdAt,
            deliveryId: delivery.message.deliveryId,
            id: delivery.message.id,
            recipientEmail: delivery.message.recipientEmail,
            recipientName: delivery.message.recipientName,
            stableMessageId: delivery.message.stableMessageId,
            subject: delivery.message.subject,
          };
    response.status(200).json({
      data: { ...delivery, message },
    });
  };

  public timeline = async (request: Request, response: Response) => {
    const { id } = deliveryParametersSchema.parse(request.params);
    const delivery = requireFound(
      await this.deliveries.findById(id, requireContext(request)),
      "DELIVERY_NOT_FOUND",
      "The delivery was not found.",
    );
    response.status(200).json({
      data: {
        attempts: delivery.attempts,
        deliveryId: delivery.id,
        events: delivery.events,
      },
    });
  };

  public createSender = async (request: Request, response: Response) => {
    const context = requireContext(request);
    response.status(201).json({
      data: await this.settings.createSender(
        senderIdentityCreateSchema.parse(request.body),
        context,
        getRequestMetadata(request),
      ),
    });
  };

  public listSenders = async (request: Request, response: Response) => {
    response
      .status(200)
      .json({ data: await this.settings.listSenders(requireContext(request)) });
  };

  public updateSender = async (request: Request, response: Response) => {
    const context = requireContext(request);
    const { id } = senderIdentityParametersSchema.parse(request.params);
    const parsed = senderIdentityUpdateSchema.parse(request.body);
    response.status(200).json({
      data: await this.settings.updateSender(
        id,
        parsed.expectedVersion,
        {
          ...(parsed.dailyQuota === undefined
            ? {}
            : { dailyQuota: parsed.dailyQuota }),
          ...(parsed.displayName === undefined
            ? {}
            : { displayName: parsed.displayName }),
          ...(parsed.hourlyQuota === undefined
            ? {}
            : { hourlyQuota: parsed.hourlyQuota }),
          ...(parsed.signature === undefined
            ? {}
            : { signature: parsed.signature }),
          ...(parsed.status === undefined ? {} : { status: parsed.status }),
          ...(parsed.timezone === undefined
            ? {}
            : { timezone: parsed.timezone }),
        },
        context,
        getRequestMetadata(request),
      ),
    });
  };

  public deleteSender = async (request: Request, response: Response) => {
    const context = requireContext(request);
    const { id } = senderIdentityParametersSchema.parse(request.params);
    const { expectedVersion } = expectedVersionRequestSchema.parse(
      request.body,
    );
    await this.settings.deleteSender(
      id,
      expectedVersion,
      context,
      getRequestMetadata(request),
    );
    response.status(204).send();
  };

  public getCompliance = async (request: Request, response: Response) => {
    response.status(200).json({
      data: await this.settings.getCompliance(requireContext(request)),
    });
  };

  public upsertCompliance = async (request: Request, response: Response) => {
    const context = requireContext(request);
    response.status(200).json({
      data: await this.settings.upsertCompliance(
        complianceProfileSchema.parse(request.body),
        context,
        getRequestMetadata(request),
      ),
    });
  };

  public listSuppressions = async (request: Request, response: Response) => {
    response.status(200).json({
      data: await this.settings.listSuppressions(requireContext(request)),
    });
  };

  public addSuppression = async (request: Request, response: Response) => {
    const context = requireContext(request);
    response.status(201).json({
      data: await this.settings.addSuppression(
        suppressionCreateSchema.parse(request.body),
        context,
        getRequestMetadata(request),
      ),
    });
  };

  public removeSuppression = async (request: Request, response: Response) => {
    const context = requireContext(request);
    const { id } = deliveryParametersSchema.parse(request.params);
    const { expectedVersion } = expectedVersionRequestSchema.parse(
      request.body,
    );
    await this.settings.removeSuppression(
      id,
      expectedVersion,
      context,
      getRequestMetadata(request),
    );
    response.status(204).send();
  };

  public listWebhooks = async (request: Request, response: Response) => {
    const context = requireContext(request);
    const { limit } = webhookListRequestSchema.parse(request.query);
    response.status(200).json({
      data: await this.settings.listWebhookEvents(limit, context),
    });
  };

  public providerStatus = (_request: Request, response: Response): void => {
    response.status(200).json({
      data: [
        {
          configured: this.gmailOAuth !== null,
          provider: "gmail",
          supportsDeliveryEvents: false,
          supportsSending: true,
        },
      ],
    });
  };

  public queueStatus = async (_request: Request, response: Response) => {
    response.status(200).json({ data: await this.operations.status() });
  };

  public startGmailOAuth = async (request: Request, response: Response) => {
    const oauth = this.requireGmailOAuth();
    const context = requireContext(request);
    const { id } = senderIdentityParametersSchema.parse(request.params);
    const { returnPath } = gmailOAuthStartSchema.parse(request.body);
    response.status(200).json({
      data: await oauth.createAuthorizationUrl(
        toScope(context),
        context.user.id,
        id,
        returnPath,
      ),
    });
  };

  public completeGmailOAuth = async (request: Request, response: Response) => {
    const context = requireContext(request);
    const result = await this.requireGmailOAuth().completeAuthorization(
      gmailOAuthCallbackSchema.parse(request.query),
      context.user.id,
    );
    response.status(200).json({
      data: {
        returnPath: result.returnPath,
        senderIdentity: result.senderIdentity.id,
      },
    });
  };

  private requireGmailOAuth(): GmailOAuthPort {
    if (this.gmailOAuth === null) {
      throw new ApplicationError(
        "GMAIL_OAUTH_NOT_CONFIGURED",
        "Gmail OAuth is not configured for this deployment.",
        503,
      );
    }
    return this.gmailOAuth;
  }

  private assertDeliveryEnabled(): void {
    if (!this.deliveryEnabled) {
      throw new ApplicationError(
        "DELIVERY_DISABLED",
        "Outbound delivery is disabled for this deployment.",
        503,
      );
    }
  }
}

export class DeliveryWebhookController {
  public constructor(
    private readonly webhooks: DeliveryWebhookService | null,
    private readonly unsubscribeService: UnsubscribeService,
  ) {}

  public receiveGmail = async (request: Request, response: Response) => {
    if (this.webhooks === null) {
      throw new ApplicationError(
        "GMAIL_WEBHOOK_NOT_CONFIGURED",
        "Gmail webhook processing is not configured.",
        503,
      );
    }
    const result = await this.webhooks.receiveGmail({
      authorizationHeader: request.header("authorization"),
      body: request.body,
      correlationId: getRequestMetadata(request).correlationId,
    });
    response.status(202).json({ data: result });
  };

  public unsubscribeInformation = (
    _request: Request,
    response: Response,
  ): void => {
    response.status(200).json({
      data: {
        message:
          "Submit a POST request to this URL to confirm your unsubscribe request.",
      },
    });
  };

  public unsubscribe = async (request: Request, response: Response) => {
    const { token } = unsubscribeParametersSchema.parse(request.params);
    unsubscribeRequestSchema.parse(request.body);
    await this.unsubscribeService.unsubscribe(token);
    response.status(202).json({
      data: {
        accepted: true,
        message: "Your unsubscribe request has been accepted.",
      },
    });
  };
}
