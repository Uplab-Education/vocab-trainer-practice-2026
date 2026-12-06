/*An expected failure that maps to an HTTP status (401, 403, 404, 409 ...). Anything else is a server bug and becomes 500*/
export class ServiceError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ServiceError";
    this.status = status;
  }
}
