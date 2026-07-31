import type { Request, Response } from "express";
import type { z } from "zod";

import { ApplicationError } from "../../../shared/errors/application-error.js";
import { getRequestMetadata } from "../../authentication/authentication.http.js";
import type { AuthenticatedRequestContext } from "../../authentication/authentication.types.js";
import type { BusinessIntelligenceService } from "./business-intelligence.service.js";
import {
  artifactHistoryQuerySchema,
  artifactParametersSchema,
  companyIntelligenceParametersSchema,
  companyIntelligenceRunSchema,
  contactArtifactQuerySchema,
  contactIntelligenceRunSchema,
  offerMatchingRunSchema,
  strategyRunSchema,
  type BusinessIntelligenceAgentName,
  type BusinessIntelligenceRunInput,
} from "./business-intelligence.schemas.js";
import type { AiArtifactType } from "@outreach-iq/database";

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

type RunSchema = z.ZodType<BusinessIntelligenceRunInput>;

export class BusinessIntelligenceController {
  public constructor(
    private readonly intelligence: BusinessIntelligenceService,
  ) {}

  public getCompanyProfile = this.latest("company_profile");
  public getPainPoints = this.latest("pain_point_analysis");
  public getOpportunities = this.latest("opportunity_detection");
  public getOffers = this.latest("offer_matching");
  public getStrategy = this.latest("outreach_strategy");
  public getPersona = this.latest("contact_persona");
  public getCommunicationStyle = this.latest("communication_style");

  public runCompanyProfile = this.run(
    "company-profile",
    companyIntelligenceRunSchema,
  );
  public runPainPoints = this.run(
    "pain-point-analysis",
    companyIntelligenceRunSchema,
  );
  public runOpportunities = this.run(
    "opportunity-detection",
    companyIntelligenceRunSchema,
  );
  public runOffers = this.run("offer-matching", offerMatchingRunSchema);
  public runStrategy = this.run("outreach-strategy", strategyRunSchema);
  public runPersona = this.run("contact-persona", contactIntelligenceRunSchema);
  public runCommunicationStyle = this.run(
    "communication-style",
    contactIntelligenceRunSchema,
  );

  public getArtifact = async (request: Request, response: Response) => {
    const { id } = artifactParametersSchema.parse(request.params);
    respondFound(
      response,
      await this.intelligence.findById(id, requireContext(request)),
      "ai_artifact",
    );
  };

  public listHistory = async (request: Request, response: Response) => {
    const { companyId } = companyIntelligenceParametersSchema.parse(
      request.params,
    );
    const query = artifactHistoryQuerySchema.parse(request.query);
    const page = await this.intelligence.listHistory(
      companyId,
      query,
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

  private latest(artifactType: AiArtifactType) {
    return async (request: Request, response: Response): Promise<void> => {
      const { companyId } = companyIntelligenceParametersSchema.parse(
        request.params,
      );
      const { contactId } = contactArtifactQuerySchema.parse(request.query);
      respondFound(
        response,
        await this.intelligence.findLatest(
          companyId,
          artifactType,
          contactId,
          requireContext(request),
        ),
        "ai_artifact",
      );
    };
  }

  private run(agentName: BusinessIntelligenceAgentName, schema: RunSchema) {
    return async (request: Request, response: Response): Promise<void> => {
      response.status(201).json({
        data: await this.intelligence.run(
          agentName,
          schema.parse(request.body),
          requireContext(request),
          getRequestMetadata(request),
        ),
      });
    };
  }
}
