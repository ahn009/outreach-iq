import type { Request, Response } from "express";

import { ApplicationError } from "../../shared/errors/application-error.js";
import { getRequestMetadata } from "../authentication/authentication.http.js";
import type { AuthenticatedRequestContext } from "../authentication/authentication.types.js";
import {
  aiExecutionQuerySchema,
  aiIdentifierSchema,
  aiPromptPreviewSchema,
  aiTestSchema,
  updateAiModelRouteSchema,
} from "./ai.schemas.js";
import type { AiService } from "./ai.service.js";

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

export class AiController {
  public constructor(private readonly ai: AiService) {}

  public listAgents = (_request: Request, response: Response): void => {
    response.status(200).json({ data: this.ai.listAgents() });
  };

  public listPrompts = async (request: Request, response: Response) => {
    response
      .status(200)
      .json({ data: await this.ai.listPrompts(requireContext(request)) });
  };

  public previewPrompt = async (request: Request, response: Response) => {
    const { id } = aiIdentifierSchema.parse(request.params);
    const { variables } = aiPromptPreviewSchema.parse(request.body);
    respondFound(
      response,
      await this.ai.previewPrompt(id, variables, requireContext(request)),
      "ai_prompt_version",
    );
  };

  public test = async (request: Request, response: Response) => {
    response.status(200).json({
      data: await this.ai.test(
        aiTestSchema.parse(request.body),
        requireContext(request),
        getRequestMetadata(request),
      ),
    });
  };

  public listExecutions = async (request: Request, response: Response) => {
    const page = await this.ai.listExecutions(
      aiExecutionQuerySchema.parse(request.query),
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

  public getExecution = async (request: Request, response: Response) => {
    const { id } = aiIdentifierSchema.parse(request.params);
    respondFound(
      response,
      await this.ai.getExecution(id, requireContext(request)),
      "ai_execution",
    );
  };

  public cancelExecution = async (request: Request, response: Response) => {
    const { id } = aiIdentifierSchema.parse(request.params);
    respondFound(
      response,
      await this.ai.cancelExecution(
        id,
        requireContext(request),
        getRequestMetadata(request),
      ),
      "ai_execution",
    );
  };

  public listModels = async (request: Request, response: Response) => {
    response
      .status(200)
      .json({ data: await this.ai.listModels(requireContext(request)) });
  };

  public updateModel = async (request: Request, response: Response) => {
    const { id } = aiIdentifierSchema.parse(request.params);
    response.status(200).json({
      data: await this.ai.updateModel(
        id,
        updateAiModelRouteSchema.parse(request.body),
        requireContext(request),
        getRequestMetadata(request),
      ),
    });
  };

  public costSummary = async (request: Request, response: Response) => {
    response
      .status(200)
      .json({ data: await this.ai.costSummary(requireContext(request)) });
  };
}
