import type { AuthenticatedRequestContext } from "./authentication.types.js";

declare global {
  namespace Express {
    interface Request {
      authentication?: AuthenticatedRequestContext;
    }
  }
}

export {};
