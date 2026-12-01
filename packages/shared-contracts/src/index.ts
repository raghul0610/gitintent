export type Result<T, E = Error> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export type Identifier = string & { readonly __brand: "Identifier" };

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}
