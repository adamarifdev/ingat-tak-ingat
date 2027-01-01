import {test} from "node:test";
import assert from "node:assert/strict";
import {readHomePreview,homePreviewKey} from "../lib/startup";
test("cached startup preview is account-specific and contains no party state or credentials",()=>{
 const raw=JSON.stringify({profile:{id:"a",handle:"mada",name:"Mada",avatar:"",ready:true,token:"secret"},practice:true,room:"old"});
 assert.deepEqual(readHomePreview(raw,"a"),{profile:{id:"a",handle:"mada",name:"Mada",avatar:"",ready:false},practice:true});
 assert.equal(readHomePreview(raw,"b"),undefined);
 assert.equal(readHomePreview("{broken","a"),undefined);
 assert.equal(readHomePreview(null,"a"),undefined);
 assert.notEqual(homePreviewKey("a"),homePreviewKey("b"));
});
