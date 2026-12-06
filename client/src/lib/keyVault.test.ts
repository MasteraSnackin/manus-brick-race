import { describe, expect, it } from "vitest";
import {
  createCreatorKeyBackup,
  creatorKeyBackupFilename,
  mergeCreatorKeys,
  parseCreatorKeyBackup,
} from "./keyVault";

const keys = [
  { id: "set-b", token: "b".repeat(32) },
  { id: "set-a", token: "a".repeat(32) },
];

describe("creator key backup", () => {
  it("round-trips keys with stable ordering and metadata", () => {
    const raw = createCreatorKeyBackup(keys, new Date("2026-12-06T12:00:00Z"));
    const parsed = JSON.parse(raw);
    expect(parsed.app).toBe("manus-brick-race");
    expect(parsed.version).toBe(1);
    expect(parsed.exportedAt).toBe("2026-12-06T12:00:00.000Z");
    expect(parsed.sets.map((entry: { id: string }) => entry.id)).toEqual([
      "set-a",
      "set-b",
    ]);
    expect(parseCreatorKeyBackup(raw)).toEqual({
      entries: [
        { id: "set-a", token: "a".repeat(32) },
        { id: "set-b", token: "b".repeat(32) },
      ],
      skipped: 0,
    });
  });

  it("rejects malformed and foreign backups", () => {
    expect(() => parseCreatorKeyBackup("not json")).toThrow("valid JSON");
    expect(() => parseCreatorKeyBackup("[]")).toThrow("doesn't look");
    expect(() =>
      parseCreatorKeyBackup(
        JSON.stringify({ app: "other", version: 1, sets: [] })
      )
    ).toThrow("different app");
    expect(() =>
      parseCreatorKeyBackup(
        JSON.stringify({ app: "manus-brick-race", version: 2, sets: [] })
      )
    ).toThrow("different app");
  });

  it("skips malformed and duplicate entries instead of failing the whole file", () => {
    const raw = JSON.stringify({
      app: "manus-brick-race",
      version: 1,
      sets: [
        { id: "ok", token: "x".repeat(20) },
        { id: "ok", token: "y".repeat(20) },
        { id: "", token: "z".repeat(20) },
        { id: "short", token: "abc" },
      ],
    });
    expect(parseCreatorKeyBackup(raw)).toEqual({
      entries: [{ id: "ok", token: "x".repeat(20) }],
      skipped: 3,
    });
  });

  it("merges new keys and reports duplicates", () => {
    const existing = { old: "old-token-123" };
    const result = mergeCreatorKeys(existing, [
      { id: "old", token: "old-token-123" },
      { id: "new", token: "new-token-456" },
      { id: "broken", token: "x" },
    ]);
    expect(result.owners).toEqual({
      old: "old-token-123",
      new: "new-token-456",
    });
    expect(result.imported).toBe(1);
    expect(result.skipped).toBe(2);
  });

  it("creates a dated, filesystem-safe backup filename", () => {
    expect(creatorKeyBackupFilename(new Date("2026-12-06T12:00:00Z"))).toBe(
      "brick-race-creator-keys-2026-12-06.json"
    );
  });
});
