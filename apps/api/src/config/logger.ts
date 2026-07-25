import pino, { type LoggerOptions } from "pino";

import { environment } from "./environment.js";

const baseOptions: LoggerOptions = {
  level: environment.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "res.headers.set-cookie",
      "*.password",
      "*.token",
      "*.accessToken",
      "*.refreshToken",
    ],
    censor: "[REDACTED]",
  },
};

export const logger =
  environment.NODE_ENV === "development"
    ? pino({
        ...baseOptions,
        transport: {
          options: {
            colorize: true,
            singleLine: true,
          },
          target: "pino-pretty",
        },
      })
    : pino(baseOptions);
