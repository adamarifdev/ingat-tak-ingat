import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {Friends} from "../app/friends";
import type {Social} from "../lib/social";
const social:Social={friends:[{id:"a",handle:"amy",name:"Amy",status:"friend",activity:"recently active",lastOnlineAt:Date.now()-301000},{id:"b",handle:"bob",name:"Bob",status:"friend",activity:"away"},{id:"c",handle:"carl",name:"Carl",status:"incoming",activity:"unknown"}],invites:[]};
const render=(data:Social=social,lobby=false)=>renderToStaticMarkup(createElement(Friends,{social:data,pending:false,lobby,inRoom:false,action:async()=>{},viewProfile:()=>{}}));
test("friends view has clean counts, truthful activity, profile and refresh controls without helper filler",()=>{
 const html=render();
 assert.match(html,/Friends<span class="friendCount">2/);
 assert.match(html,/Requests<span class="friendCount">1/);
 assert.match(html,/Invites<span class="friendCount">0/);
 assert.match(html,/Last online 5m ago/);
 assert.match(html,/Last online unavailable/);
 assert.doesNotMatch(html,/>Recently active<|>Away<|>Unknown</);
 assert.match(html,/aria-label="View profile of Amy"/);
 assert.match(html,/aria-label="Remove Amy"/);
 assert.match(html,/aria-label="Refresh friends"/);
 assert.doesNotMatch(html,/Open or refresh Friends|Activity reflects|Invite friends directly/);
});
test("friends retain lobby invitations and a concise empty state",()=>{
 assert.match(render(social,true),/>Invite<\/button>/);
 assert.doesNotMatch(render(),/>Invite<\/button>/);
 assert.match(render({friends:[],invites:[]}),/No friends yet/);
 assert.match(render({friends:[],invites:[]}),/Add a friend by username/);
});
