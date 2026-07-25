import { randomUUID } from "node:crypto";

import type { Request, Response } from "express";

import type { RequestMetadata } from "./authentication.types.js";

export const toWebHeaders = (request: Request): Headers => {
  const headers = new Headers();

  for (const [name, value] of Object.entries(request.headers)) {
    if (typeof value === "string") {
      headers.set(name, value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(name, item);
      }
    }
  }

  const expressIpAddress = request.ip?.trim();
  const remoteAddress =
    expressIpAddress === undefined || expressIpAddress.length === 0
      ? request.socket.remoteAddress?.trim()
      : expressIpAddress;
  if (remoteAddress !== undefined && remoteAddress.length > 0) {
    headers.set("x-client-ip", remoteAddress);
  }

  return headers;
};

export const getRequestMetadata = (request: Request): RequestMetadata => {
  const rawRequestId =
    typeof request.id === "string" || typeof request.id === "number"
      ? String(request.id)
      : (request.header("x-request-id") ?? randomUUID());
  const requestId = rawRequestId.trim().slice(0, 128) || randomUUID();
  const incomingCorrelationId = request
    .header("x-correlation-id")
    ?.trim()
    .slice(0, 128);
  const expressIpAddress = request.ip?.trim();
  const ipAddress =
    expressIpAddress === undefined || expressIpAddress.length === 0
      ? request.socket.remoteAddress?.trim()
      : expressIpAddress;

  return {
    correlationId:
      incomingCorrelationId === undefined || incomingCorrelationId.length === 0
        ? requestId
        : incomingCorrelationId,
    ipAddress:
      ipAddress === undefined || ipAddress.length === 0 ? null : ipAddress,
    requestId,
    userAgent: request.header("user-agent")?.slice(0, 4_096) ?? null,
  };
};

export const forwardAuthenticationHeaders = (
  response: Response,
  headers: Headers,
): void => {
  for (const cookie of headers.getSetCookie()) {
    response.appendHeader("set-cookie", cookie);
  }
};
