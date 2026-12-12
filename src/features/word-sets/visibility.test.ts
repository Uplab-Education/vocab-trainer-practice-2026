import { afterEach, describe, expect, test, vi } from "vitest";
import { WordSetRepository } from "@/server/repositories/word-set-repository";
import { WordSet } from "@/server/domain/word-set";
import { filterVisibleWordSets } from "./visibility";

vi.mock("@/db", () => ({ db: {} }));

const sets = [
  { id: "public", isPublic: true, ownerId: null },
  { id: "shared", isPublic: false, ownerId: "t" },
  { id: "private", isPublic: false, ownerId: "other" },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe("filterVisibleWordSets", () => {
  test("a guest sees only public sets", async () => {
    expect(await filterVisibleWordSets(null, sets)).toEqual([sets[0]]);
  });

  test("a teacher sees public sets and own sets", async () => {
    const teacher = { id: "t", name: "T", email: "t@x.io", role: "admin" as const };
    expect(await filterVisibleWordSets(teacher, sets)).toEqual([sets[0], sets[1]]);
  });

  test("a student sees the sets that WordSetRepository makes available", async () => {
    vi.spyOn(WordSetRepository.getInstance(), "findAvailableFor").mockResolvedValue([
      new WordSet("public", "P", null, [], null, true),
      new WordSet("shared", "S", null, [], "t", false),
    ]);
    const student = { id: "s", name: "S", email: "s@x.io", role: "user" as const };

    expect(await filterVisibleWordSets(student, sets)).toEqual([sets[0], sets[1]]);
  });
});
