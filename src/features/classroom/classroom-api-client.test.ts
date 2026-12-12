import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ApiError } from "@/features/api/request-json";
import { ClassroomApiClient } from "./classroom-api-client";

/*The groups page talks to the ClassroomService only through these HTTP calls to the ApiServer*/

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

describe("ClassroomApiClient", () => {
  test("joinGroup posts the invite code", async () => {
    const group = { id: "g1", name: "A1", inviteCode: null, studentCount: 1, sharedWordSetIds: [] };
    fetchMock.mockResolvedValue(json(200, group));

    await expect(new ClassroomApiClient().joinGroup("ABC123")).resolves.toEqual(group);
    expect(fetchMock).toHaveBeenCalledWith("/api/services/classroom/groups/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: "ABC123" }),
    });
  });

  test("renewInviteCode returns the new code", async () => {
    fetchMock.mockResolvedValue(json(200, { inviteCode: "NEW999" }));

    await expect(new ClassroomApiClient().renewInviteCode("g1")).resolves.toBe("NEW999");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/services/classroom/groups/g1/invite-code");
  });

  test("removeStudent sends DELETE and resolves on 204", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(new ClassroomApiClient().removeStudent("g1", "s1")).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0]).toEqual(["/api/services/classroom/groups/g1/students/s1", { method: "DELETE", headers: undefined, body: undefined }]);
  });

  test("a wrong invite code becomes an ApiError", async () => {
    fetchMock.mockResolvedValue(json(404, { error: "Invalid invite code" }));

    await expect(new ClassroomApiClient().joinGroup("nope")).rejects.toEqual(new ApiError(404, "Invalid invite code"));
  });
});
