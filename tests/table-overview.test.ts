import { test } from "node:test";
import assert from "node:assert/strict";
import { rivalPowerDraw, seatedPlayers, hiddenSlots, visibleCardSlots, overviewLayout, slotGrid } from "../lib/table-overview";

for (let count = 2; count <= 13; count++) {
  test(`${count} players fit around the piles in turn order from every seat`, () => {
    const players = Array.from({ length: count }, (_, i) => ({ id: String(i) }));
    const { seats, width, height } = overviewLayout(count);
    assert.equal(seats.length, count);
    assert.equal(Math.abs(seats[0].x), 0);
    assert.ok(seats[0].y > 0);
    for (const [index, player] of players.entries()) {
      const rotated = seatedPlayers(players, player.id);
      assert.deepEqual(rotated, seats.map((_, i) => players[(index + i) % count]));
    }
    // The four backs occupy the inner row of each seat. The larger
    // invisible tap targets are checked separately by the oval layout test.
    const { size, columns } = slotGrid(4, 1.34, .50);
    assert.equal(columns, 4);
    const rowWidth = width * 16 * (columns + (columns - 1) * .1) * size / 1.82;
    const rowHeight = height * 10 * 1.4 * size;
    const rowY = (y:number) => y + (y >= 100 ? -1 : 1) * .235 * height * 10;
    for (const [i, { x, y }] of seats.entries()) {
      assert.ok(Math.abs(x) + width * 8 <= 800 && Math.abs(y) + height * 5 <= 500);
      assert.ok(Math.abs(x) >= 180 + width * 8 || Math.abs(y) >= 180 + height * 5);
      for (const p of seats.slice(0, i)) {
        assert.ok(Math.abs(p.x - x) >= rowWidth + 8 || Math.abs(rowY(p.y) - rowY(y)) >= rowHeight + 8);
      }
    }
  });
}

test("mask every occupied slot including private reveals without compacting holes", () => {
  assert.deepEqual(hiddenSlots(["7H", null, "?", "KS", null, "2D", "X1"]),
    ["?", null, "?", "?", null, "?", "?"]);
});

test("only the local player's hidden Jack and 8 draws open rival targeting", () => {
  const draw = {
    phase: "held", actor: "me", gameId: "game", fromStock: true, held: "8D",
    last: { kind: "draw", actor: "me", id: "draw1" },
  } as const;
  for (const held of ["8D", "8H", "8S", "8C", "JD", "JH", "JS", "JC"]) {
    const board = { ...draw, held };
    const key = rivalPowerDraw(board, "me");
    assert.ok(key);
    assert.equal(rivalPowerDraw({ ...board }, "me"), key);
    assert.notEqual(rivalPowerDraw({ ...board, last: { ...draw.last, id: "draw2" } }, "me"), key);
    assert.equal(rivalPowerDraw({ ...board, fromStock: false }, "me"), undefined);
    assert.equal(rivalPowerDraw({ ...board, phase: "peek" }, "me"), undefined);
    assert.equal(rivalPowerDraw(board, "other"), undefined);
  }
  for (const held of [null, "?", "7C", "KH", "QS", "3H", "X1"]) {
    assert.equal(rivalPowerDraw({ ...draw, held }, "me"), undefined);
  }
});

test("every penalty slot fits its seat and the expanded hand, up to a full deck", () => {
  for (const [width, height] of [[1.34, .50], [1.46, .56], [1.48, .72]]) {
    for (let count = 4; count <= 54; count++) {
      const { columns, size } = slotGrid(count, width, height);
      const rows = Math.ceil(count / columns);
      assert.ok(size > 0 && (columns * 1.1 - .1) * size <= width);
      assert.ok((rows * 1.5 - .1) * size <= height);
    }
  }
});

test("matched temporary slots disappear without renumbering fixed cards",()=>{
 assert.deepEqual(visibleCardSlots(["?","?","?","?",null]),["?","?","?","?"]);
 assert.deepEqual(visibleCardSlots(["?",null,"?","?",null,"?",null]),["?",null,"?","?",null,"?"]);
 assert.deepEqual(visibleCardSlots([null,null,null,null]),[null,null,null,null]);
});

test("the oval seats leave a clear centre and stay in clockwise order from the local hand", () => {
  for (let count = 2; count <= 13; count++) {
    const { seats, width, height } = overviewLayout(count);
    assert.equal(seats.length, count);
    assert.equal(seats[0].x, 0);
    assert.equal(seats[0].y, Math.max(...seats.map(p => p.y)));
    let angle = -1;
    for (const [i, point] of seats.entries()) {
      // Seat sizes are upper bounds in percent, including the held card.
      const x = point.x / 16, y = point.y / 10;
      assert.ok(Math.abs(x) + width / 2 <= 50 && Math.abs(y) + height / 2 <= 50);
      assert.ok(Math.abs(x) >= 16.5 + width / 2 || Math.abs(y) >= 22 + height / 2);
      const next = Math.atan2(x === 0 ? 0 : -x, y) + (x > 0 ? 2 * Math.PI : 0);
      assert.ok(next > angle, `seat ${i} of ${count} in order`);
      angle = next;
      for (const p of seats.slice(0, i)) {
        assert.ok(Math.abs(p.x - point.x) / 16 >= width || Math.abs(p.y - point.y) / 10 >= height,
          `seat ${i} of ${count} stays clear of all previous seats`);
      }
    }
  }
});
