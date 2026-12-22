// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {describe,expect,it,vi} from "vitest";
import {HistoricalStudyReward} from "../src/components/HistoricalStudyReward";

const {confirm}=vi.hoisted(()=>({confirm:vi.fn()}));
vi.mock("../src/features/journey-v2",()=>({confirmV2Study:confirm}));

describe("XP confirmation for published study of the historical stage",()=>{
 for(const awarded of [true,false])it(awarded?"shows +15 XP only after server confirms":"does not claim duplicate XP",async()=>{
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const rootElement=document.createElement("div");document.body.append(rootElement);
  const root=createRoot(rootElement);
  const runId="00000000-0000-4000-8000-000000000001";
  const onRecorded=vi.fn();
  try{
   confirm.mockResolvedValueOnce({awarded});
   await act(async()=>root.render(createElement(HistoricalStudyReward,{runId,studyKey:"published-historical-study",onRecorded})));
   const button=rootElement.querySelector("button")!;
   expect(button.disabled).toBe(true);
   expect(confirm).not.toHaveBeenCalled();
   await act(async()=>rootElement.querySelector("input")!.click());
   expect(button.disabled).toBe(false);
   await act(async()=>button.click());
   expect(confirm.mock.calls).toEqual([[runId,"published-historical-study",true]]);
   expect(rootElement.querySelector('[role="status"]')?.textContent).toBe(awarded?"Estudo confirmado · +15 XP":"XP deste estudo já registrado.");
   expect(onRecorded).toHaveBeenCalledOnce();
  }finally{
   await act(async()=>root.unmount());rootElement.remove();confirm.mockClear();vi.unstubAllGlobals();
  }
 });
});
