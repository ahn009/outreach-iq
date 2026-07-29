import type { Request, Response } from "express";

import { ApplicationError } from "../../shared/errors/application-error.js";
import { getRequestMetadata } from "../authentication/authentication.http.js";
import type { AuthenticatedRequestContext } from "../authentication/authentication.types.js";
import {
  createResearchJobSchema,
  researchCompanyIdentifierSchema,
  researchIdentifierSchema,
  researchJobQuerySchema,
} from "./research.schemas.js";
import type { ResearchService } from "./research.service.js";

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

export class ResearchController {
  public constructor(private readonly research: ResearchService) {}

  public createJob = async (request: Request, response: Response) => {
    const data = await this.research.createJob(
      createResearchJobSchema.parse(request.body),
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(201).json({ data });
  };

  public listJobs = async (request: Request, response: Response) => {
    const page = await this.research.listJobs(
      researchJobQuerySchema.parse(request.query),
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

  public getJob = async (request: Request, response: Response) => {
    const { id } = researchIdentifierSchema.parse(request.params);
    respondFound(
      response,
      await this.research.getJob(id, requireContext(request)),
      "research_job",
    );
  };

  public getProfile = async (request: Request, response: Response) => {
    const { companyId } = researchCompanyIdentifierSchema.parse(request.params);
    respondFound(
      response,
      await this.research.getProfile(companyId, requireContext(request)),
      "research_profile",
    );
  };

  public getSource = async (request: Request, response: Response) => {
    const { id } = researchIdentifierSchema.parse(request.params);
    respondFound(
      response,
      await this.research.getSource(id, requireContext(request)),
      "research_source",
    );
  };

  public getSnapshot = async (request: Request, response: Response) => {
    const { id } = researchIdentifierSchema.parse(request.params);
    respondFound(
      response,
      await this.research.getSnapshot(id, requireContext(request)),
      "research_snapshot",
    );
  };

  public getEvidence = async (request: Request, response: Response) => {
    const { id } = researchIdentifierSchema.parse(request.params);
    respondFound(
      response,
      await this.research.getEvidence(id, requireContext(request)),
      "research_evidence",
    );
  };
}
