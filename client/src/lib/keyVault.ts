export interface CreatorKeyEntry {
  id: string;
  token: string;
}

export interface CreatorKeyBackup {
  app: "manus-brick-race";
  version: 1;
  exportedAt: string;
  sets: CreatorKeyEntry[];
}

export interface KeyImportResult {
  entries: CreatorKeyEntry[];
  skipped: number;
}

export interface KeyMergeResult {
  owners: Record<string, string>;
  imported: number;
  skipped: number;
}

const BACKUP_APP = "manus-brick-race";
const BACKUP_VERSION = 1;
const MAX_KEYS = 200;

function validEntry(value: unknown): value is CreatorKeyEntry {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" &&
    entry.id.length >= 1 &&
    entry.id.length <= 24 &&
    typeof entry.token === "string" &&
    entry.token.length >= 8 &&
    entry.token.length <= 64
  );
}

export function createCreatorKeyBackup(
  entries: CreatorKeyEntry[],
  now: Date = new Date()
): string {
  const seen = new Set<string>();
  const sets = entries
    .filter(validEntry)
    .filter(entry => {
      if (seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    })
    .slice(0, MAX_KEYS)
    .sort((a, b) => a.id.localeCompare(b.id));
  const backup: CreatorKeyBackup = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    sets,
  };
  return JSON.stringify(backup, null, 2);
}

export function parseCreatorKeyBackup(raw: string): KeyImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("That doesn't look like a brick-race key backup.");
  }
  const backup = parsed as Record<string, unknown>;
  if (backup.app !== BACKUP_APP || backup.version !== BACKUP_VERSION) {
    throw new Error("That key backup is from a different app or version.");
  }
  if (!Array.isArray(backup.sets)) {
    throw new Error("The key backup is missing its build list.");
  }

  const seen = new Set<string>();
  const entries: CreatorKeyEntry[] = [];
  let skipped = 0;
  for (const value of backup.sets) {
    if (
      !validEntry(value) ||
      seen.has(value.id) ||
      entries.length >= MAX_KEYS
    ) {
      skipped += 1;
      continue;
    }
    seen.add(value.id);
    entries.push({ id: value.id, token: value.token });
  }
  return { entries, skipped };
}

export function mergeCreatorKeys(
  existing: Record<string, string>,
  entries: CreatorKeyEntry[]
): KeyMergeResult {
  const owners = { ...existing };
  let imported = 0;
  let skipped = 0;
  for (const entry of entries) {
    if (!validEntry(entry) || Object.keys(owners).length >= MAX_KEYS) {
      skipped += 1;
      continue;
    }
    if (owners[entry.id] === entry.token) {
      skipped += 1;
      continue;
    }
    owners[entry.id] = entry.token;
    imported += 1;
  }
  return { owners, imported, skipped };
}

export function creatorKeyBackupFilename(now: Date = new Date()): string {
  return `brick-race-creator-keys-${now.toISOString().slice(0, 10)}.json`;
}
