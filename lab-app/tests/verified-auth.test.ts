import {afterEach,describe,expect,it,vi} from "vitest";
import type {SupabaseClient,Session,AuthChangeEvent,User} from "@supabase/supabase-js";
import {watchVerifiedAuth} from "../src/lib/verified-auth";
type Auth=Pick<SupabaseClient["auth"],"onAuthStateChange"|"getUser">;
const session=(id:string,token:string)=>({access_token:token,user:{id}} as Session);
const user=(id:string,admin=false):User=>({
 id,
 email:id+"@example.test",
 app_metadata:{labgame_orchestrator_admin:admin},
 user_metadata:{},
 aud:"authenticated",
 created_at:"2026-01-01T00:00:00.000Z",
});
function setup(){
 let emit:(event:AuthChangeEvent,session:Session|null)=>void=()=>{};
 const unsubscribe=vi.fn();
 const getUser=vi.fn();
 const observer={pending:vi.fn(),verified:vi.fn(),recovery:vi.fn()};
 const auth={getUser,onAuthStateChange:(callback:typeof emit)=>{emit=callback;return {data:{subscription:{unsubscribe}}}}} as unknown as Auth;
 const stop=watchVerifiedAuth(auth,observer);
 return {emit,getUser,observer,stop,unsubscribe};
}
afterEach(()=>vi.useRealTimers());
describe("verified auth gate",()=>{
 it("does not trust cached user metadata and verifies exact token",async()=>{
  vi.useFakeTimers();
  const s=setup();
  s.getUser.mockResolvedValue({data:{user:user("a")},error:null});
  s.emit("INITIAL_SESSION",session("a","token-a"));
  expect(s.observer.verified).not.toHaveBeenCalled();
  await vi.runAllTimersAsync();
  expect(s.getUser).toHaveBeenCalledWith("token-a");
  expect(s.observer.verified).toHaveBeenCalledWith({id:"a",email:"a@example.test",agentAdmin:false});
  s.stop();
 });
 it("fails closed for invalid or mismatched identity",async()=>{
  vi.useFakeTimers();
  const s=setup();
  s.getUser.mockResolvedValue({data:{user:user("b",true)},error:null});
  s.emit("SIGNED_IN",session("a","token-a"));
  await vi.runAllTimersAsync();
  expect(s.observer.verified).toHaveBeenCalledWith(null);
  s.stop();
 });
 it("ignores a late verification after logout",async()=>{
  vi.useFakeTimers();
  const s=setup();
  let resolve:(value:unknown)=>void=()=>{};
  s.getUser.mockImplementation(()=>new Promise(r=>{resolve=r}));
  s.emit("SIGNED_IN",session("a","token-a"));
  await vi.advanceTimersByTimeAsync(0);
  s.emit("SIGNED_OUT",null);
  resolve({data:{user:user("a",true)},error:null});
  await vi.runAllTimersAsync();
  expect(s.observer.verified.mock.calls).toEqual([[null]]);
  s.stop();
  expect(s.unsubscribe).toHaveBeenCalledOnce();
 });
 it("handles network errors without granting access",async()=>{
  vi.useFakeTimers();
  const s=setup();
  s.getUser.mockRejectedValue(new Error("network unavailable"));
  s.emit("TOKEN_REFRESHED",session("a","token-a"));
  await vi.runAllTimersAsync();
  expect(s.observer.verified).toHaveBeenCalledWith(null);
  s.stop();
 });
});
