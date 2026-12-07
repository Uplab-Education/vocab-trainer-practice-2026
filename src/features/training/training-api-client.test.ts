import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { TrainingDirection, TrainingMode } from "./contract";
import { ApiError } from "@/features/api/request-json";
import { TrainingApiClient } from "./training-api-client";

/*Remote Proxy: the client looks like a local ITrainingApi and turns every call into one HTTP request*/

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("TrainingApiClient", () => {
  test("startSession posts JSON to the ApiServer and returns the session id", async () => {
    fetchMock.mockResolvedValue(json(201, { sessionId: "s1" }));

    const id = await new TrainingApiClient().startSession("set", TrainingMode.QUIZ, TrainingDirection.EN_UA);

    expect(id).toBe("s1");
    expect(fetchMock).toHaveBeenCalledWith("/api/services/training/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wordSetId: "set", mode: "QUIZ", direction: "EN_UA" }),
    });
  });

  test("a 204 answer resolves without a body", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(new TrainingApiClient("/base").nextQuestion("a/b")).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][0]).toBe("/base/training/sessions/a%2Fb/next");
  });

  test("an error status becomes an ApiError with the status and the message of the server", async () => {
    fetchMock.mockResolvedValue(json(409, { error: "Session already finished" }));

    const failure = new TrainingApiClient().getQuestion("s1");

    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({ status: 409, message: "Session already finished" });
  });
});
