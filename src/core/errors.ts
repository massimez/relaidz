import type { CarrierId } from "./types.ts";

export type RelaiDzErrorCode =
  | "AUTH_ERROR"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "RATE_LIMIT"
  | "NOT_SUPPORTED"
  | "CARRIER_ERROR";

export interface RelaiDzErrorOptions {
  carrier?: CarrierId;
  cause?: unknown;
  code: RelaiDzErrorCode;
  details?: unknown;
  statusCode?: number;
}

export class RelaiDzError extends Error {
  readonly code: RelaiDzErrorCode;
  readonly carrier?: CarrierId;
  readonly statusCode?: number;
  readonly details?: unknown;

  constructor(message: string, options: RelaiDzErrorOptions) {
    super(message, { cause: options.cause });
    this.name = new.target.name;
    this.code = options.code;
    this.carrier = options.carrier;
    this.statusCode = options.statusCode;
    this.details = options.details;
  }
}

export class AuthError extends RelaiDzError {
  constructor(
    message: string,
    carrier?: CarrierId,
    details?: unknown,
    statusCode = 401
  ) {
    super(message, { code: "AUTH_ERROR", carrier, statusCode, details });
  }
}

export class ValidationError extends RelaiDzError {
  constructor(
    message: string,
    carrier?: CarrierId,
    details?: unknown,
    statusCode = 400
  ) {
    super(message, {
      code: "VALIDATION_ERROR",
      carrier,
      statusCode,
      details,
    });
  }
}

export class NotFoundError extends RelaiDzError {
  constructor(message: string, carrier?: CarrierId, details?: unknown) {
    super(message, { code: "NOT_FOUND", carrier, statusCode: 404, details });
  }
}

export class RateLimitError extends RelaiDzError {
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    carrier?: CarrierId,
    details?: unknown,
    retryAfterSeconds?: number
  ) {
    super(message, { code: "RATE_LIMIT", carrier, statusCode: 429, details });
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class NotSupportedError extends RelaiDzError {
  constructor(message: string, carrier?: CarrierId) {
    super(message, { code: "NOT_SUPPORTED", carrier });
  }
}

export class CarrierError extends RelaiDzError {
  constructor(
    message: string,
    options: Omit<RelaiDzErrorOptions, "code"> = {}
  ) {
    super(message, { ...options, code: "CARRIER_ERROR" });
  }
}
