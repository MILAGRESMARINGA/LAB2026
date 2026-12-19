import {beforeEach,describe,expect,it,vi} from "vitest";
const {updateUser}=vi.hoisted(()=>({updateUser:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{auth:{updateUser}}}));
import {updateAccountPassword} from "../src/features/auth";
describe("Recuperação de acesso LABGAME",()=>{
 beforeEach(()=>updateUser.mockReset());
 it("exige senha de pelo menos oito caracteres",async()=>{
  await expect(updateAccountPassword("1234567")).rejects.toThrow("8 caracteres");
  expect(updateUser).not.toHaveBeenCalled();
 });
 it("atualiza a senha pelo Supabase Auth",async()=>{
  updateUser.mockResolvedValue({error:null});
  await updateAccountPassword("NovaSenhaSegura2026!");
  expect(updateUser).toHaveBeenCalledWith({password:"NovaSenhaSegura2026!"});
 });
});
