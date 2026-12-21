import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {readFileSync} from "node:fs";
import {expect,it,vi} from "vitest";

it("explica como instalar sem oferecer APK e liga o cadastro às informações",async()=>{
 vi.stubGlobal("navigator",{onLine:true});
 try{
  const {default:LaunchWebsite}=await import("../src/components/LaunchWebsite");
  const html=renderToStaticMarkup(createElement(LaunchWebsite,{page:"install"}));
  expect(html).toContain("href=\"#instalacao\"");
  expect(html).toContain("Android (Chrome)");
  expect(html).toContain("iPhone (Safari)");
  expect(html).toContain("href=\"/privacidade\"");
  expect(html).toContain("href=\"/creditos\"");
 }finally{vi.unstubAllGlobals()}
});
it("deixa a minuta de privacidade identificada e dá os créditos da edição",async()=>{
 const {default:LaunchWebsite}=await import("../src/components/LaunchWebsite");
 const privacy=renderToStaticMarkup(createElement(LaunchWebsite,{page:"privacy"}));
 const credits=renderToStaticMarkup(createElement(LaunchWebsite,{page:"credits"}));
 expect(privacy).toContain("Minuta em revisão");
 expect(privacy).toContain("vínculo com igreja");
 expect(credits).toContain("Copyright © 2007, 2010 by Biblica, Inc.");
 expect(credits).toContain("https://creativecommons.org/licenses/by-sa/4.0");
});
it("publica dimensões reais dos ícones de instalação",()=>{
 const manifest=JSON.parse(readFileSync("public/manifest.webmanifest","utf8"));
 for(const size of [192,512,180]){
  const path=size===180?"public/icons/labgame-apple.png":"public"+manifest.icons.find((i:{sizes:string})=>i.sizes===size+"x"+size).src;
  const png=readFileSync(path);
  expect(png.subarray(1,4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16),png.readUInt32BE(20)]).toEqual([size,size]);
 }
});
