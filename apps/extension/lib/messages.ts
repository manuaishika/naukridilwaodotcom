export type ApiPath =
  | "/api/v1/analyze-job"
  | "/api/v1/answers"
  | "/api/v1/applications";

export type ToBackground =
  | { type: "api"; path: ApiPath; body: unknown }
  | { type: "connect"; session: { accessToken: string; refreshToken: string; expiresAt: number } }
  | { type: "status" };

export type ApiReply =
  | { ok: true; data: unknown }
  | { ok: false; status: number; error: string };

export type StatusReply = { connected: boolean; webOrigin: string };
