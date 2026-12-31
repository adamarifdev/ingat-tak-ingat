import { test } from "node:test";
import assert from "node:assert/strict";
import { seatedPlayers, hiddenSlots, tableLayout, slotGrid } from "../lib/table-overview";

for (let count = 2; count <= 13; count++) {
  test(`${count} players fit around the piles in turn order from every seat`, () => {
    const players = Array.from({ length: count }, (_, i) => ({ id: String(i) }));
    const { seats, width, height } = tableLayout(count);
    assert.equal(seats.length, count);
    assert.equal(Math.abs(seats[0].x), 0);
    assert.ok(seats[0].y > 0);
    for (const [index, player] of players.entries()) {
      const rotated = seatedPlayers(players, player.id);
      assert.deepEqual(rotated, seats.map((_, i) => players[(index + i) % count]));
    }
    for (const [i, { x, y }] of seats.entries()) {
      assert.ok(Math.abs(x) + width / 2 <= 800 && Math.abs(y) + height / 2 <= 500);
      assert.ok(Math.abs(x) >= 180 + width / 2 || Math.abs(y) >= 180 + height / 2);
      for (const p of seats.slice(0, i)) {
        assert.ok(Math.abs(p.x - x) >= width + 8 || Math.abs(p.y - y) >= height + 8);
      }
    }
  });
}

test("mask every occupied slot including private reveals without compacting holes", () => {
  assert.deepEqual(hiddenSlots(["7H", null, "?", "KS", null, "2D", "X1"]),
    ["?", null, "?", "?", null, "?", "?"]);
});

test("every penalty slot fits its seat, up to a full deck", () => {
  for (let count = 4; count <= 54; count++) {
    const { columns, size } = slotGrid(count);
    const rows = Math.ceil(count / columns);
    assert.ok(size > 0 && (columns * 1.1 - .1) * size <= 1.46);
    assert.ok((rows * 1.5 - .1) * size <= .56);
  }
});
