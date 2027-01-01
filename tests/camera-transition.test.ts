import {test} from "node:test";
import assert from "node:assert/strict";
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
