import type { Response } from "express";

type Client = Response;

const subscribers = new Map<string, Set<Client>>();

function key(code: string): string {
  return code.trim().toUpperCase();
}

export function subscribeRoom(code: string, client: Client): () => void {
  const roomCode = key(code);
  let clients = subscribers.get(roomCode);
  if (!clients) {
    clients = new Set();
    subscribers.set(roomCode, clients);
  }
  clients.add(client);
  return () => {
    const current = subscribers.get(roomCode);
    if (!current) return;
    current.delete(client);
    if (current.size === 0) subscribers.delete(roomCode);
  };
}

export function broadcastRoom(code: string): void {
  const clients = subscribers.get(key(code));
  if (!clients) return;
  for (const client of [...clients]) {
    try {
      client.write("event: room\ndata: {}\n\n");
    } catch {
      clients.delete(client);
    }
  }
  if (clients.size === 0) subscribers.delete(key(code));
}

export function roomSubscriberCount(code: string): number {
  return subscribers.get(key(code))?.size ?? 0;
}
