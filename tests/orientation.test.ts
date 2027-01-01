import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("game and tutorial remain accessible without a rotation gate",()=>{
 const table=readFileSync("app/table.tsx","utf8"),css=readFileSync("app/style.css","utf8");
 const tutorial=readFileSync("app/tutorial.tsx","utf8"),lesson=readFileSync("app/tutorial.css","utf8");
 assert.doesNotMatch(table,/Turn your device sideways|className="rotateNotice"/);
 assert.doesNotMatch(css,/\.matchScene, \.game\s*\{\s*display:\s*none/);
 assert.match(css,/@media \(orientation: portrait\) \{\s*main:has\(\.matchScene\)/);
 assert.match(css,/\.matchScene \.game\.fanGame,\.matchScene \.game\.fanGame:not\(\.memorizing\)/);
 assert.match(css,/\.matchScene \.cameraSwitchDock,\.matchScene \.cameraSwitchDock\.cameraSwitchHost/);
 assert.doesNotMatch(tutorial,/Turn your phone sideways|wide\.matches/);
 assert.doesNotMatch(lesson,/\.learnGame \.learnStage\s*\{\s*display:\s*none/);
 assert.match(readFileSync("app/table-camera.ts","utf8"),/if \(!document.hidden\) \{/);
 // Continue to request landscape on platforms that support orientation lock.
 assert.match(table,/o\.lock\("landscape"\)/);
});
