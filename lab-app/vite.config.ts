import {defineConfig} from "vitest/config";
import react from "@vitejs/plugin-react";
import {loadEnv,type Connect,type Plugin} from "vite";
import {createBibleHandler} from "./server/api-bible";

function localBibleApi(mode: string): Plugin {
 const env=loadEnv(mode, process.cwd(), ["API_BIBLE_KEY","BIBLE_ID"]);
 const handle=createBibleHandler(env);
 const middleware: Connect.NextHandleFunction=(req,res,next)=>{
  const url=new URL(req.url??"/","http://localhost");
  if(url.pathname!=="/api/bible")return next();
  void handle(new Request(url,{method:req.method})).then(async response=>{
   res.writeHead(response.status,Object.fromEntries(response.headers));
   res.end(await response.text());
  }).catch(next);
 };
 return {
  name:"labgame-local-bible-api",
  configureServer:server=>{server.middlewares.use(middleware)},
  configurePreviewServer:server=>{server.middlewares.use(middleware)},
 };
}

/** Node's security-gate tests live in scripts/tests, not in Vitest. */
export default defineConfig(({mode})=>({
 plugins:[react(),localBibleApi(mode)],
 build:{rollupOptions:{input:{app:"index.html",journey:"journey-preview.html"}}},
 test:{include:["tests/**/*.test.ts"]}
}));
