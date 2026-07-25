import type { Request, Response } from "express";

import type { SuccessResponse } from "@outreach-iq/shared-types";

import { ApplicationError } from "../../shared/errors/application-error.js";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  profileUpdateSchema,
  registrationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "./authentication.schemas.js";
import type { AuthenticationService } from "./authentication.service.js";
import {
  forwardAuthenticationHeaders,
  getRequestMetadata,
  toWebHeaders,
} from "./authentication.http.js";

const requireContext = (request: Request) => {
  if (request.authentication === undefined) {
    throw new ApplicationError(
      "AUTHENTICATION_REQUIRED",
      "A valid authenticated session is required.",
      401,
    );
  }

  return request.authentication;
};

export class AuthenticationController {
  public constructor(private readonly service: AuthenticationService) {}

  public register = async (request: Request, response: Response) => {
    const input = registrationSchema.parse(request.body);
    const result = await this.service.register(
      input,
      getRequestMetadata(request),
      toWebHeaders(request),
    );
    const body: SuccessResponse<typeof result.data> = { data: result.data };
    response.status(201).json(body);
  };

  public login = async (request: Request, response: Response) => {
    const input = loginSchema.parse(request.body);
    const result = await this.service.login(
      input,
      getRequestMetadata(request),
      toWebHeaders(request),
    );
    forwardAuthenticationHeaders(response, result.headers);
    const body: SuccessResponse<typeof result.data> = { data: result.data };
    response.status(200).json(body);
  };

  public logout = async (request: Request, response: Response) => {
    const result = await this.service.logout(
      requireContext(request),
      getRequestMetadata(request),
      toWebHeaders(request),
    );
    forwardAuthenticationHeaders(response, result.headers);
    response.status(200).json({ data: result.data });
  };

  public logoutAll = async (request: Request, response: Response) => {
    const result = await this.service.logoutAll(
      requireContext(request),
      getRequestMetadata(request),
      toWebHeaders(request),
    );
    forwardAuthenticationHeaders(response, result.headers);
    response.status(200).json({ data: result.data });
  };

  public forgotPassword = async (request: Request, response: Response) => {
    const input = forgotPasswordSchema.parse(request.body);
    const data = await this.service.forgotPassword(
      input,
      getRequestMetadata(request),
      toWebHeaders(request),
    );
    response.status(202).json({ data });
  };

  public resetPassword = async (request: Request, response: Response) => {
    const input = resetPasswordSchema.parse(request.body);
    const data = await this.service.resetPassword(
      input,
      getRequestMetadata(request),
      toWebHeaders(request),
    );
    response.status(200).json({ data });
  };

  public changePassword = async (request: Request, response: Response) => {
    const input = changePasswordSchema.parse(request.body);
    const result = await this.service.changePassword(
      input,
      requireContext(request),
      getRequestMetadata(request),
      toWebHeaders(request),
    );
    forwardAuthenticationHeaders(response, result.headers);
    response.status(200).json({ data: result.data });
  };

  public verifyEmail = async (request: Request, response: Response) => {
    const input = verifyEmailSchema.parse(request.body);
    const result = await this.service.verifyEmail(
      input,
      getRequestMetadata(request),
      toWebHeaders(request),
    );
    forwardAuthenticationHeaders(response, result.headers);
    response.status(200).json({ data: result.data });
  };

  public me = (request: Request, response: Response) => {
    response
      .status(200)
      .json({ data: this.service.getContext(requireContext(request)) });
  };

  public session = (request: Request, response: Response) => {
    response.status(200).json({ data: requireContext(request).session });
  };

  public updateProfile = async (request: Request, response: Response) => {
    const input = profileUpdateSchema.parse(request.body);
    const data = await this.service.updateProfile(
      input,
      requireContext(request),
      getRequestMetadata(request),
    );
    response.status(200).json({ data });
  };
}
