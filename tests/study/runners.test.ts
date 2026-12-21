import { expect,it } from "vitest";
import { validateChoice } from "@/research/runners/agent";
import { delay,scripted } from "@/research/runners/scripted";

it("replays scripted choices with a stable seed",()=>{
  const run=()=>Array.from({length:11},(_,i)=>[scripted(i,i===10?"2 + 3":""),delay(13,i)]);
  expect(run()).toEqual(run());
  expect(run()[10][0]).toMatchObject({action:"answer",value:5});
  expect(()=>scripted(31,"")).toThrow();
});
it("rejects unsupported tools, missing token records and any paid inference",()=>{
  const usage={input:1,output:1,costUSD:0};
  expect(()=>validateChoice({action:"answer",value:4},["answer"],usage)).not.toThrow();
  expect(()=>validateChoice({action:"navigate"},["answer"],usage)).toThrow();
  for(const change of [{input:0},{costUSD:.01},{output:NaN}])
    expect(()=>validateChoice({action:"answer",value:4},["answer"],{...usage,...change})).toThrow();
});
