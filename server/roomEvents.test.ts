import { describe, expect, it } from "vitest";
import {
  broadcastRoom,
  roomSubscriberCount,
  subscribeRoom,
} from "./roomEvents";

function fakeClient() {
  const writes: string[] = [];
  return {
    writes,
    client: {
      write: (chunk: string) => {
        writes.push(chunk);
        return true;
      },
    } as never,
  };
}

describe("room events", () => {
  it("normalizes codes, broadcasts only to subscribers and cleans up", () => {
    const first = fakeClient();
    const second = fakeClient();
    const unsubscribeFirst = subscribeRoom("demo", first.client);
    const unsubscribeSecond = subscribeRoom("DEMO", second.client);
    expect(roomSubscriberCount("demo")).toBe(2);

    broadcastRoom("Demo");
    expect(first.writes).toEqual(["event: room\ndata: {}\n\n"]);
    expect(second.writes).toEqual(["event: room\ndata: {}\n\n"]);

    unsubscribeFirst();
    expect(roomSubscriberCount("DEMO")).toBe(1);
    unsubscribeSecond();
    expect(roomSubscriberCount("DEMO")).toBe(0);
    expect(() => unsubscribeSecond()).not.toThrow();
  });

  it("ignores broadcasts for rooms with no listeners", () => {
    expect(() => broadcastRoom("NOBODY")).not.toThrow();
    expect(roomSubscriberCount("NOBODY")).toBe(0);
  });
});
