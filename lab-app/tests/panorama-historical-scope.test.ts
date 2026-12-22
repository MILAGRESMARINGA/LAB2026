// @vitest-environment jsdom
import {act,createElement} from "react";
import {createRoot,type Root} from "react-dom/client";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {getBibleProjectVideos} from "../src/domain/bibleproject";
import {BibleProjectPlayer} from "../src/components/BibleProjectPlayer";

const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{rpc}}));
vi.mock("@mux/mux-player-react",async()=>({default:(await import("react")).forwardRef(()=>null)}));
const runId="00000000-0000-4000-8000-000000000001";
const resource=getBibleProjectVideos("Gênesis")[0];
let container: HTMLDivElement;
let root: Root;

describe("real Panorama component with historical-only release",()=>{
 beforeEach(()=>{
  vi.stubEnv("VITE_LAB_V2_READY","false");
  vi.stubEnv("VITE_LAB_HISTORICAL_SOLO_READY","true");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  vi.stubGlobal("IntersectionObserver",class {observe(){} disconnect(){}});
  vi.stubGlobal("ResizeObserver",class {observe(){} disconnect(){}});
  rpc.mockResolvedValue({data:{ready:false},error:null});
  container=document.createElement("div");
  document.body.append(container);
  root=createRoot(container);
 });
 afterEach(async()=>{
  await act(async()=>root.unmount());
  container.remove();
  rpc.mockReset();
  vi.unstubAllGlobals();vi.unstubAllEnvs();
 });
 async function open(run:string|null|undefined){
  await act(async()=>root.render(createElement(BibleProjectPlayer,{resource,book:"Gênesis",signedIn:true,
   runId:run,onClose:()=>{},onBonus:()=>{}})));
 }
 it("binds state to the historical run UUID even when the old V2 flag is off",async()=>{
  await open(runId);
  expect(rpc).toHaveBeenCalledWith("lab_video_watch",expect.objectContaining({p_run:runId,p_action:"state"}));
 });
 it("does not start a V1 session while a V2 or historical run is unavailable",async()=>{
  await open(null);
  expect(rpc).not.toHaveBeenCalled();
  expect(container.textContent).toContain("Ative sua Jornada");
 });
 it("preserves intentional V1 and resynchronizes after the run starts",async()=>{
  await open(undefined);
  expect(rpc).toHaveBeenCalledWith("lab_video_watch",expect.objectContaining({p_run:null,p_action:"state"}));
  rpc.mockClear();
  await open(runId);
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(rpc).toHaveBeenCalledWith("lab_video_watch",expect.objectContaining({p_run:runId,p_action:"state"}));
 });
});
