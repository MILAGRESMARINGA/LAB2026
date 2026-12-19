import {expect,it,vi} from "vitest";
import {verifyCpfRecovery,verifyFirstAccessCode} from "../src/features/auth";
const {invoke,setSession}=vi.hoisted(()=>({invoke:vi.fn(),setSession:vi.fn()}));
vi.mock("../src/lib/supabase",()=>({supabase:{auth:{setSession},functions:{invoke}}}));
const code="01234567";
const challenge="issued-by-edge";
it("preserva os oito dígitos do cadastro, incluindo o zero inicial",async()=>{
 invoke.mockResolvedValueOnce({data:{outcome:"registration",registrationToken:"proof"}});
 await expect(verifyFirstAccessCode(challenge,code)).resolves.toBe("proof");
 expect(invoke).toHaveBeenLastCalledWith("labgame-cpf-access",{body:{action:"verify_contact",challenge,code}});
});
it("troca somente o código e o desafio da recuperação pela sessão",async()=>{
 invoke.mockResolvedValueOnce({data:{accessToken:"access",refreshToken:"refresh"}});
 setSession.mockResolvedValueOnce({data:{session:{}}});
 await verifyCpfRecovery(challenge,code);
 expect(invoke).toHaveBeenLastCalledWith("labgame-cpf-access",{body:{action:"verify_recovery",challenge,code}});
 expect(setSession).toHaveBeenCalledWith({access_token:"access",refresh_token:"refresh"});
});
