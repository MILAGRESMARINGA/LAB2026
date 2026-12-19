import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(file)=>readFileSync(new URL(file,import.meta.url),"utf8");

test("signup and password recovery templates honor Supabase allowlisted RedirectTo",()=>{
 for(const [name,file,type] of [
  ["signup","../../supabase/email-templates/confirm-signup.html","email"],
  ["recovery","../../supabase/email-templates/reset-password.html","recovery"]
 ]){
  const html=read(file);
  assert.ok(html.includes('href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type='+type+'"'),
   name+" must honor the requested callback route");
  assert.ok(html.includes("{{ .Token }}"),name+" should include OTP for the PWA");
  assert.doesNotMatch(html,/https:\/\/labgame-biblia\.vercel\.app\/auth\//,
   name+" must not hardcode old production redirects");
 }
});
test("completed CPF recovery navigates to the password page on the current origin",()=>{
 const access=read("../../src/components/AccountAccess.tsx");
 const urls=read("../../src/lib/auth-urls.ts");
 assert.match(access,/await verifyCpfRecovery\(challenge,otp\);\s+window\.location\.assign\(recoveryAfterOtpPath\(\)\)/);
 assert.match(urls,/recoveryAfterOtpPath=\(\)=>"\/auth\/reset-password"/);
});
