import type { Request, Response } from "express";

import { ApplicationError } from "../../../shared/errors/application-error.js";
import { getRequestMetadata } from "../../authentication/authentication.http.js";
import type { AuthenticatedRequestContext } from "../../authentication/authentication.types.js";
import type { EmailDraftGenerationService } from "./email-draft-generation.service.js";
import type { EmailDraftService } from "./email-draft.service.js";
import {
  artifactParametersSchema,
  artifactReviewSchema,
  draftListQuerySchema,
  draftParametersSchema,
  draftRegenerateSchema,
  draftTransitionSchema,
  draftVersionParametersSchema,
  emailDraftGenerationSchema,
} from "./email-intelligence.schemas.js";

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

const respondFound = (
  response: Response,
  value: unknown,
  entity: string,
): void => {
  if (value === null) {
    throw new ApplicationError(
      `${entity.toUpperCase()}_NOT_FOUND`,
      `${entity} not found.`,
      404,
    );
  }
  response.status(200).json({ data: value });
};

export class EmailDraftController {
  public constructor(
    private readonly generation: EmailDraftGenerationService,
    private readonly drafts: EmailDraftService,
  ) {}

  public list = async (request: Request, response: Response): Promise<void> => {
    const page = await this.drafts.list(
      draftListQuerySchema.parse(request.query),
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

  public get = async (request: Request, response: Response): Promise<void> => {
    const { id } = draftParametersSchema.parse(request.params);
    respondFound(
      response,
      await this.drafts.findById(id, requireContext(request)),
      "email_draft",
    );
  };

  public getVersion = async (
    request: Request,
    response: Response,
  ): Promise<void> => {
    const { id, versionNumber } = draftVersionParametersSchema.parse(
      request.params,
    );
    respondFound(
      response,
      await this.drafts.findVersion(id, versionNumber, requireContext(request)),
      "email_draft_version",
    );
  };

  public generate = async (
    request: Request,
    response: Response,
  ): Promise<void> => {
    response.status(201).json({
      data: await this.generation.generate(
        emailDraftGenerationSchema.parse(request.body),
        requireContext(request),
        getRequestMetadata(request),
      ),
    });
  };

  public regenerate = async (
    request: Request,
    response: Response,
  ): Promise<void> => {
    const { id } = draftParametersSchema.parse(request.params);
    const body = draftRegenerateSchema.parse(request.body);
    response.status(201).json({
      data: await this.generation.regenerate(
        id,
        body.expectedVersion,
        body.routeKey,
        requireContext(request),
        getRequestMetadata(request),
      ),
    });
  };

  public review = this.transition("review");
  public approve = this.transition("approve");
  public reject = this.transition("reject");
  public archive = this.transition("archive");

  public reviewArtifact = async (
    request: Request,
    response: Response,
  ): Promise<void> => {
    const { id } = artifactParametersSchema.parse(request.params);
    const body = artifactReviewSchema.parse(request.body);
    response.status(201).json({
      data: await this.drafts.reviewArtifact(
        id,
        body.decision,
        body.notes,
        requireContext(request),
        getRequestMetadata(request),
      ),
    });
  };

  private transition(action: "approve" | "archive" | "reject" | "review") {
    return async (request: Request, response: Response): Promise<void> => {
      const { id } = draftParametersSchema.parse(request.params);
      const body = draftTransitionSchema.parse(request.body);
      response.status(200).json({
        data: await this.drafts.transition(
          id,
          action,
          body.expectedVersion,
          body.notes,
          requireContext(request),
          getRequestMetadata(request),
        ),
      });
    };
  }
}
