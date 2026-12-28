import { afterAll,beforeAll,expect,test } from "bun:test";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { letGoWhenDone, loadEditions } from "./test-library.ts";
import { newRoom,roomCommand } from "./room-model.ts";
import { viewOf } from "./test-stored.ts";
import type { OperatorOptions } from "../shared/room-person.ts";
import type { RoomCatalog } from "../shared/room.ts";
letGoWhenDone();

// The whole library is loaded before the test, outside its 20 s: every model added makes the loading longer, not the test.
let tmp="",catalog:RoomCatalog;
beforeAll(async()=>{tmp=mkdtempSync(join(tmpdir(),"room-operator-controls-"));catalog=(await loadEditions(join(tmp,"build"))).catalog;},120_000);   // not the folder itself: library-archive/ lies beside the build folder (T-01)
afterAll(()=>rmSync(tmp,{recursive:true,force:true}));

test("room operator uses the pinned body definitions, named postures, scoped aims and existing undo writer",()=>{
  let current=newRoom("f5822df0-a772-499c-b9a5-1db5cf95788a","Rig operator",catalog,"small");
  const call=(id:string,args:object={})=>{const result=roomCommand(current,catalog,{id,args});current=result.record;return result.result;};
  const people=()=>viewOf(current,catalog).people;
  const set=(args:object)=>call("person.set",{person:"operator-a",...args});
  const options=call("person.options",{person:"operator-a"}) as OperatorOptions;
  expect(options.presets).toContain("P5 woman");
  expect(options.postures).toContain("RELAXED_STAND");
  expect(options.controls.map(c=>c.id)).toContain("r_sittingheight");
  const eye=()=>call("person.measure",{person:"operator-a",to:{part:"station-a",member:"S_mon_screen"}}) as {metres:number};
  const baseline=eye().metres;
  set({preset:"P5 woman",tone:"dark",glasses:false,headset:false});expect(people()[0]?.state.sex).toBe("female");
  expect(Math.abs(eye().metres-baseline)).toBeGreaterThan(.005);
  set({body:{stature:1610,r_sittingheight:.2}});expect(people()[0]?.state.preset).toBeNull();
  expect(people()[0]?.state.body.stature).toBe(1610);
  const version=current.told.version;expect(()=>set({body:{stature:3000}})).toThrow();expect(current.told.version).toBe(version);
  set({aims:{right_hand:{mode:"point",target:"S_ts_screen"},left_foot:{mode:"floor"}}});
  set({aims:{right_hand:{mode:"touch",target:"S_ts_screen"}}});
  expect(people()[0]?.state.aims?.right_hand).toEqual({mode:"touch",target:"S_ts_screen"});
  expect(people()[0]?.state.aims?.left_foot).toEqual({mode:"floor"});
  set({posture:"relaxed stand"});expect(people()[0]?.state.posture).toBe("RELAXED_STAND");expect(people()[0]?.state.aims).toBeUndefined();
  expect(eye).toThrow("operating posture");expect(()=>set({aims:{look:"S_mon_screen"}})).toThrow("operating posture");
  call("undo");expect(people()[0]?.state.posture).toBe("operating");expect(people()[0]?.state.aims?.right_hand).toMatchObject({mode:"touch"});
  expect(()=>call("person.set",{person:"operator-a",seat:"station-b"})).toThrow("already sits");
  call("person.remove",{person:"operator-b"});call("person.set",{person:"operator-a",seat:"station-b"});expect(people()[0]?.seat).toBe("station-b");
  expect(()=>call("person.options",{seat:"display-a"})).toThrow("station");
},20000);
