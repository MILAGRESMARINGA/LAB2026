import {expect,it,vi} from "vitest";
import {verifyEmailCode} from "../src/features/auth";
const verify=vi.hoisted(()=>vi.fn());
vi.mock("../src/lib/supabase",()=>({supabase:{auth:{verifyOtp:verify}}}));
const email="test@example.com";
it("preserves the entire code including leading zeroes",async()=>{
 for(const type of ["email","recovery"] as const){
  for(const token of ["012345","01234567","0123456789"]){
   verify.mockResolvedValueOnce({data:{session:{}},error:null});
   await verifyEmailCode(email,token,type);
   expect(verify).toHaveBeenLastCalledWith({email,token,type});
  }
 }
});
it("rejects malformed codes without truncating or sending them",async()=>{
 verify.mockClear();
 for(const token of ["12345","12345678901","123X4567"])
  await expect(verifyEmailCode(email,token,"recovery")).rejects.toThrow();
 expect(verify).not.toHaveBeenCalled();
});
