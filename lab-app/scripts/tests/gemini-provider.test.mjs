import test from "node:test";
import assert from "node:assert/strict";
import { geminiPilotAllowed, buildGeminiRequest, normalizeGeminiResponse, validGeminiPatch, sendGeminiRequest, GEMINI_URL } from "../../../.agents/scripts/gemini-provider.mjs";

const env = { LAB_LLM_PROVIDER: "gemini", LAB_GEMINI_FREE_ONLY_CONFIRMED: "true", GITHUB_ACTOR: "MILAGRESMARINGA", AGENT_ISSUE_NUMBER: "47", GEMINI_API_KEY: "fake-test-key" };
test("Gemini cannot start without explicit free-only owner configuration and zero budgets", () => {
  assert.equal(geminiPilotAllowed(env, 0, 0), true);
  for (const [key, value] of [["LAB_GEMINI_FREE_ONLY_CONFIRMED", ""], ["GITHUB_ACTOR", "github-actions[bot]"], ["AGENT_ISSUE_NUMBER", ""], ["GEMINI_API_KEY", ""], ["LAB_LLM_PROVIDER", "openai"]])
    assert.equal(geminiPilotAllowed({...env,[key]:value},0,0),false);
  assert.equal(geminiPilotAllowed(env,1,0),false);
  assert.equal(geminiPilotAllowed(env,0,0.1),false);
});
const canonical = { input: [{ role:"system",content:"system" },{role:"user",content:"public source"}], max_output_tokens: 6000, text:{format:{schema:{type:"object"}}} };
test("Gemini request uses one structured candidate with no tools or model-selected endpoints", () => {
  const body = buildGeminiRequest(canonical);
  assert.equal(body.generationConfig.candidateCount,1);
  assert.equal(body.generationConfig.maxOutputTokens,6000);
  assert.equal(body.generationConfig.responseMimeType,"application/json");
  assert.equal(body.contents[0].parts[0].text,"public source");
  assert.equal(body.tools,undefined);
  assert.throws(()=>buildGeminiRequest({...canonical,max_output_tokens:6001}));
});
const response = {candidates:[{finishReason:"STOP",content:{parts:[{thought:true,text:"not output"},{text:'{"agent":"test"}'}]}}],usageMetadata:{promptTokenCount:30,candidatesTokenCount:8,thoughtsTokenCount:9}};
test("Gemini normalization counts thinking tokens and ignores thought text",()=>{
  assert.deepEqual(normalizeGeminiResponse(response),{output_text:'{"agent":"test"}',usage:{input_tokens:30,output_tokens:17}});
  assert.throws(()=>normalizeGeminiResponse({...response,candidates:[{...response.candidates[0],finishReason:"MAX_TOKENS"}]}));
  assert.throws(()=>normalizeGeminiResponse({...response,usageMetadata:{}}));
  assert.throws(()=>normalizeGeminiResponse({...response,promptFeedback:{blockReason:"SAFETY"}}));
});
const patch = {agent:"ux-designer",summary:"Safe patch",files:[{path:"lab-app/src/style.css",find:"a",content:"b"}],test_commands:["npm test"],estimated_incremental_cost_brl:0,production_mutation_required:false,blocked_reason:""};
test("Gemini patches must satisfy exact schema, bounded strings and zero cash budget",()=>{
  assert.equal(validGeminiPatch(patch,"ux-designer"),true);
  for(const invalid of [{...patch,summary:"x".repeat(501)},{...patch,production_mutation_required:true},{...patch,estimated_incremental_cost_brl:1},{...patch,test_commands:["curl example.com"]},{...patch,unexpected:true}])
    assert.equal(validGeminiPatch(invalid,"ux-designer"),false);
});
test("mocked provider call never exposes the key in URL and does not retry", async()=>{
  let calls=0;
  const res=await sendGeminiRequest(buildGeminiRequest(canonical),"fake-test-key",1000,async(url,opts)=>{
    calls++;
    assert.equal(url,GEMINI_URL);
    assert.equal(opts.redirect,"error");
    assert.equal(opts.headers["x-goog-api-key"],"fake-test-key");
    assert.equal(url.includes("fake-test-key"),false);
    return new Response("",{status:429});
  });
  assert.equal(res.status,429);
  assert.equal(calls,1);
});
