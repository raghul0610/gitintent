export type Result<T, E = Error> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export type Identifier = string & { readonly __brand: "Identifier" };

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export type CloudOperationStatus =
  | "queued"
  | "preparing"
  | "awaiting_approval"
  | "running"
  | "verifying"
  | "completed"
  | "failed"
  | "rejected";

export interface CloudOperationEvent {
  id: string;
  run_id: string;
  sequence: number;
  status: CloudOperationStatus;
  step: string;
  message: string;
  created_at: string;
}
