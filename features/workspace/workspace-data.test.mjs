import test from "node:test";
import assert from "node:assert/strict";
import {loadWorkspace,workspaceHref,isCanvasView} from "./workspace-data.ts";
import {createDemoRepository} from "../demo/demo-repository.ts";

test("workspace application loads current Universe through existing Repository", async () => {
  const repo=createDemoRepository();
  const canon=await loadWorkspace(repo,"aot-demo","canon");
  const au=await loadWorkspace(repo,"aot-demo","survey-au");
  assert.equal(au.characters.length,4);
  assert.equal(au.universe.id,"survey-au");
  assert.match(au.profiles.mikasa.fields.background.text,/父母仍在世/);
  assert.equal(au.profiles.mikasa.fields.background.source,"user");
  assert.equal(canon.profiles.mikasa.fields.background.source,"canon");
  assert.equal("color" in au.characters[0],false);
});
test("unknown project or Universe does not fall back to another workspace",async()=>{
  assert.equal(await loadWorkspace(createDemoRepository(),"unknown","canon"),null);
  assert.equal(await loadWorkspace(createDemoRepository(),"aot-demo","unknown"),null);
});
test("only current Universe members enter the canvas",async()=>{
  const repo=createDemoRepository();
  const narrowed={...repo,listCharacterProfiles:async(scope)=>(await repo.listCharacterProfiles(scope)).filter(p=>p.characterId==="eren")};
  const result=await loadWorkspace(narrowed,"aot-demo","survey-au");
  assert.deepEqual(result.characters.map(c=>c.id),["eren"]);
  assert.deepEqual(Object.keys(result.profiles),["eren"]);
});
test("inconsistent member is an error instead of missing data being hidden",async()=>{
  const repo=createDemoRepository();
  await assert.rejects(()=>loadWorkspace({...repo,getResolvedCharacterProfile:async()=>null},"aot-demo","canon"));
});
test("navigation preserves scope, encodes IDs and clears character for non-profile views",()=>{
  const url=workspaceHref("project / 1","world & 2","character","custom # person");
  const params=new URL(url,"http://localhost").searchParams;
  assert.equal(params.get("project"),"project / 1");
  assert.equal(params.get("universe"),"world & 2");
  assert.equal(params.get("character"),"custom # person");
  assert.equal(new URL(workspaceHref("p","u","world","c"),"http://localhost").searchParams.has("character"),false);
  assert.equal(isCanvasView("character"),true);
  assert.equal(isCanvasView("fake-agent-result"),false);
});
