import {test} from "node:test";
import assert from "node:assert/strict";
import { cameraLayers, openingCardFrames, SEAT_REVEAL } from "../lib/camera-transition";
import {closingCardFrames,CLOSE_HAND_REVEAL,CLOSE_CAMERA_MS,CLOSE_CAMERA_EASE} from "../lib/camera-transition";
test("return flight starts at the seat and hands off to the full-sized card before finishing",()=>{
 const frames=closingCardFrames("seat","hand");
 assert.deepEqual(frames[0],{transform:"seat",opacity:1,offset:0});
 assert.equal(frames[1].transform,"hand");
 assert.equal(frames[1].offset,CLOSE_HAND_REVEAL[1].offset);
 assert.equal(frames[1].opacity,1);
 assert.equal(CLOSE_HAND_REVEAL[1].opacity,0);
 assert.equal(frames[2].transform,"hand");
 assert.equal(frames[2].opacity,0);
 assert.equal(CLOSE_HAND_REVEAL[2].opacity,1);
 assert.equal(CLOSE_CAMERA_MS,400);
 assert.equal(CLOSE_CAMERA_EASE,"cubic-bezier(.22,.61,.36,1)");
});

test("both camera directions keep the entire rail in bounds and separate the two sets of labels", () => {
  for (const opening of [true, false]) {
    const { hand, table, felt } = cameraLayers(opening);
    const [outgoing, incoming] = opening ? [hand, table] : [table, hand];
    assert.equal(outgoing[0].opacity, 1);
    assert.equal(outgoing.at(-1)?.opacity, 0);
    assert.equal(incoming[0].opacity, 0);
    assert.equal(incoming.at(-1)?.opacity, 1);
    assert.ok(outgoing.find(f => !f.opacity)!.offset <= incoming.filter(f => !f.opacity).at(-1)!.offset);
    assert.equal(felt[0].opacity, Number(!opening));
    assert.equal(felt.at(-1)?.opacity, Number(opening));
    assert.ok([...hand, ...table, ...felt].every(frame => !("transform" in frame)));
  }
});

test("the local fan lands at the seat before the actual backs fade in", () => {
  const frames = openingCardFrames("fan", "seat");
  assert.equal(frames[0].transform, "fan");
  assert.equal(frames[1].offset, SEAT_REVEAL[1].offset);
  assert.equal(SEAT_REVEAL[1].opacity, 0);
  assert.equal(frames[1].transform, "seat");
  assert.equal(frames[1].opacity, 1);
  assert.equal(frames[2].transform, "seat");
  assert.equal(frames[2].offset, SEAT_REVEAL[2].offset);
  assert.equal(frames[2].opacity, 1);
  assert.equal(SEAT_REVEAL[2].opacity, 1);
  assert.equal(frames[3].opacity, 0);
});
