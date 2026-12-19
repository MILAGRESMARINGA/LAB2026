import {describe,expect,it} from "vitest";
import {readingGroupInviteLinks} from "../src/features/reading-group-invite";

describe("convites para grupos de leitura",()=>{
 it("compartilha o mesmo link no WhatsApp e no Telegram e preserva caracteres especiais",()=>{
  const token="1678b876-4b08-49d0-9490-48a125bcf472";
  const group="Fé, Oração & Ação";
  const links=readingGroupInviteLinks("https://labgame.example",token,group);
  const invite=new URL(links.url);
  expect(invite.searchParams.get("tab")).toBe("ranking");
  expect(new URLSearchParams(invite.hash.slice(1)).get("convite")).toBe(token);
  const message=`Vamos ler a Bíblia juntos? Participe do grupo ${group} no LABGAME!`;
  const whatsapp=new URL(links.whatsapp);
  expect(whatsapp.origin).toBe("https://wa.me");
  expect(whatsapp.searchParams.get("text")).toBe(message+"\n"+links.url);
  const telegram=new URL(links.telegram);
  expect(telegram.origin+telegram.pathname).toBe("https://t.me/share/url");
  expect(telegram.searchParams.get("url")).toBe(links.url);
  expect(telegram.searchParams.get("text")).toBe(message);
 });
});
