/**
 * Local identity (documented auth stub).
 *
 * Friends-only play does not need accounts yet. A browser gets a random player
 * id and name; a creator also keeps a secret key per set. Possession of that
 * key is what authorizes editing — copy it to open your studio on another
 * browser. Replacing this module with real auth later only needs the same
 * three concepts: playerId, playerName, and a per-set creator credential.
 */

import {
  createCreatorKeyBackup,
  mergeCreatorKeys,
  parseCreatorKeyBackup,
} from "./keyVault";

export interface PlayerIdentity {
  id: string;
  name: string;
}

const PLAYER_KEY = "brickrace.player.v1";
const OWNERS_KEY = "brickrace.owners.v1";
const CREATOR_NAME_KEY = "brickrace.creatorName.v1";
const HELP_KEY = "brickrace.seenHelp.v1";
const PRACTICE_KEY = "brickrace.seenPractice.v1";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode / storage full: the session still works in memory.
  }
}

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getPlayer(): PlayerIdentity | null {
  const player = read<PlayerIdentity | null>(PLAYER_KEY, null);
  if (!player?.id) return null;
  return player;
}

export function ensurePlayer(name?: string): PlayerIdentity {
  const existing = getPlayer();
  const trimmed = name?.trim();
  if (existing) {
    if (trimmed && trimmed !== existing.name) {
      const updated = { ...existing, name: trimmed.slice(0, 24) };
      write(PLAYER_KEY, updated);
      return updated;
    }
    return existing;
  }
  const player: PlayerIdentity = {
    id: newId(),
    name: (trimmed || "Builder").slice(0, 24),
  };
  write(PLAYER_KEY, player);
  return player;
}

export function setPlayerName(name: string): PlayerIdentity {
  return ensurePlayer(name);
}

export function getCreatorName(): string {
  return read<string>(CREATOR_NAME_KEY, "");
}

export function setCreatorName(name: string): void {
  write(CREATOR_NAME_KEY, name.trim().slice(0, 24));
}

type OwnerMap = Record<string, string>;

export function getOwnerToken(setId: string): string | null {
  return read<OwnerMap>(OWNERS_KEY, {})[setId] ?? null;
}

export function rememberOwnerToken(setId: string, token: string): void {
  const owners = read<OwnerMap>(OWNERS_KEY, {});
  owners[setId] = token;
  write(OWNERS_KEY, owners);
}

export function forgetOwnerToken(setId: string): void {
  const owners = read<OwnerMap>(OWNERS_KEY, {});
  delete owners[setId];
  write(OWNERS_KEY, owners);
}

export function listOwnedSets(): Array<{ id: string; token: string }> {
  return Object.entries(read<OwnerMap>(OWNERS_KEY, {})).map(([id, token]) => ({
    id,
    token,
  }));
}

export function exportCreatorKeys(): string {
  return createCreatorKeyBackup(listOwnedSets());
}

export function importCreatorKeys(raw: string): { imported: number; skipped: number } {
  const parsed = parseCreatorKeyBackup(raw);
  const merged = mergeCreatorKeys(read<OwnerMap>(OWNERS_KEY, {}), parsed.entries);
  write(OWNERS_KEY, merged.owners);
  return { imported: merged.imported, skipped: merged.skipped + parsed.skipped };
}

export function hasSeenHelp(): boolean {
  return read<boolean>(HELP_KEY, false);
}

export function markHelpSeen(): void {
  write(HELP_KEY, true);
}

export function hasSeenPractice(): boolean {
  return read<boolean>(PRACTICE_KEY, false);
}

export function markPracticeSeen(): void {
  write(PRACTICE_KEY, true);
}
