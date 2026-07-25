import { ApplicationError } from "../../shared/errors/application-error.js";

export const authenticationFailure = (): ApplicationError =>
  new ApplicationError(
    "AUTHENTICATION_FAILED",
    "The supplied authentication details are invalid.",
    401,
  );

export const invalidSession = (): ApplicationError =>
  new ApplicationError(
    "AUTHENTICATION_REQUIRED",
    "A valid authenticated session is required.",
    401,
  );
