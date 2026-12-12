/*Course project: one HTTP call to the ApiServer, shared by the browser-side API clients*/

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function requestJson<T>(url: string, method: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 204) {
    return null as T;
  }

  const data = await response.json();
  if (!response.ok) {
    throw new ApiError(response.status, data.error);
  }

  return data as T;
}
