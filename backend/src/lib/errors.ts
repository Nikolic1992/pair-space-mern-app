export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const unauthorized = (message = "Sign in to continue.") =>
  new AppError(401, "unauthorized", message);
export const forbidden = (message = "You don't have access to this.") =>
  new AppError(403, "forbidden", message);
export const notFound = (message = "Not found.") => new AppError(404, "not_found", message);
export const conflict = (code: string, message: string) => new AppError(409, code, message);
export const gone = (message: string) => new AppError(410, "meeting_ended", message);
