import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {expect,it} from "vitest";
import {SupportChat} from "../src/components/SupportChat";

it("mostra o e-mail de suporte oficial mesmo antes de o atendimento carregar",()=>{
 const html=renderToStaticMarkup(createElement(SupportChat,{userId:"fixture"}));
 expect(html).toContain('href="mailto:suporte@institutoavivamento.com.br"');
 expect(html).toContain("Carregando conversas");
 expect(html).not.toContain("api.whatsapp");
});
