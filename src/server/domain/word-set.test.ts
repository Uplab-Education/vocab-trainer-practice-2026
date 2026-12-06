import { describe, expect, test } from "vitest";
import { Teacher } from "./user";
import { Word, WordSet } from "./word-set";

const teacher = new Teacher("t1", "Tom", "tom@example.com", null);
const apple = new Word("w1", "apple", "яблуко", null);
const tree = new Word("w2", "tree", "дерево", null);

describe("WordSet", () => {
  test("is public and has no owner by default, like the starter sets", () => {
    const wordSet = new WordSet("set", "Set", null, [apple]);

    expect(wordSet.isPublic).toBe(true);
    expect(wordSet.ownerId).toBeNull();
    expect(wordSet.isOwnedBy(teacher)).toBe(false);
  });

  test("knows its owner", () => {
    expect(new WordSet("set", "Set", null, [], teacher.id, false).isOwnedBy(teacher)).toBe(true);
  });

  test("adds and removes words", () => {
    const wordSet = new WordSet("set", "Set", null, [apple]);

    wordSet.addWord(tree);
    expect(wordSet.getWordCount()).toBe(2);

    wordSet.removeWord("w1");
    expect(wordSet.words).toEqual([tree]);
  });

  test("rejects a duplicate word and a missing word", () => {
    const wordSet = new WordSet("set", "Set", null, [apple]);

    expect(() => wordSet.addWord(apple)).toThrowError(/already in the set/);
    expect(() => wordSet.removeWord("missing")).toThrowError(/not found/);
  });

  test("does not share the word list it was built from", () => {
    const source = [apple];
    const wordSet = new WordSet("set", "Set", null, source);

    wordSet.addWord(tree);

    expect(source).toHaveLength(1);
  });
});
