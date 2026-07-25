export interface SuccessResponse<Data, Meta = never> {
  readonly data: Data;
  readonly meta?: Meta;
}

export interface ApiError {
  readonly code: string;
  readonly details?: readonly unknown[];
  readonly message: string;
}

export interface ErrorResponse {
  readonly error: ApiError;
}
