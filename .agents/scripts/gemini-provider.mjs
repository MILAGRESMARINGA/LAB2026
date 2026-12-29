// Gemini is an opt-in, free-tier pilot for public-repository development only.
// A flag is an operator attestation, NOT proof of the provider's billing state.
export const GEMINI_MODEL = "gemini-3.8-flash";
export const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/" + GEMINI_MODEL + ":generateContent";

export function geminiPilotAllowed(env, approvedBudget, approvedUsd) {
  return env.LAB_LLM_PROVIDER === "gemini" &&
    env.LAB_GEMINI_FREE_ONLY_CONFIRMED === "true" &&
    env.GITHUB_ACTOR === "MILAGRESMARINGA" &&
    /^[1-9][0-9]*$/.test(env.AGENT_ISSUE_NUMBER ?? "") &&
    typeof env.GEMINI_API_KEY === "string" && env.GEMINI_API_KEY.length > 0 &&
    approvedBudget === 0 && approvedUsd === 0;
}

export function buildGeminiRequest(openaiRequest) {
  if (openaiRequest?.input?.length !== 2 ||
      openaiRequest.input[0]?.role !== "system" ||
      openaiRequest.input[1]?.role !== "user" ||
      typeof openaiRequest.input[0].content !== "string" ||
      typeof openaiRequest.input[1].content !== "string" ||
      !openaiRequest.text?.format?.schema ||
      !Number.isSafeInteger(openaiRequest.max_output_tokens) ||
      openaiRequest.max_output_tokens < 1 || openaiRequest.max_output_tokens > 6000)
    throw Error("Unsupported agent request shape");
  return {
    systemInstruction: { parts: [{ text: openaiRequest.input[0].content +
      "\nGemini free-tier pilot: report estimated_incremental_cost_brl as 0. Never request paid services." }] },
    contents: [{ role: "user", parts: [{ text: openaiRequest.input[1].content }] }],
    generationConfig: {
      candidateCount: 1,
      maxOutputTokens: openaiRequest.max_output_tokens,
      responseMimeType: "application/json",
      responseJsonSchema: openaiRequest.text.format.schema,
    },
  };
}

export function normalizeGeminiResponse(payload) {
  const candidates = payload?.candidates;
  const usage = payload?.usageMetadata;
  if (payload?.promptFeedback?.blockReason || !Array.isArray(candidates) ||
      candidates.length !== 1 || candidates[0].finishReason !== "STOP")
    throw Error("Gemini response blocked or incomplete");
  const parts = candidates[0].content?.parts;
  if (!Array.isArray(parts) || !parts.length) throw Error("Gemini response has no text");
  const answer = parts.filter(part => part.thought !== true);
  if (!answer.length || answer.some(part => typeof part.text !== "string" ||
      part.functionCall || part.executableCode || part.codeExecutionResult))
    throw Error("Unexpected Gemini output part");
  const input = usage?.promptTokenCount;
  const visible = usage?.candidatesTokenCount;
  const thoughts = usage?.thoughtsTokenCount ?? 0;
  if (![input, visible, thoughts].every(n => Number.isSafeInteger(n) && n >= 0))
    throw Error("Gemini token usage missing");
  return { output_text: answer.map(part => part.text).join(""),
    usage: { input_tokens: input, output_tokens: visible + thoughts } };
}

// Gemini JSON schema does not enforce maxLength. Validate the same patch shape locally.
export function validGeminiPatch(result, agent) {
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const exactKeys = (value, keys) => object(value) && Object.keys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value, key));
  const bounded = (value, max) => typeof value === "string" && value.length <= max;
  const commands = ["npm run verify:engineering", "npm test", "npm run build"];
  return exactKeys(result, ["agent","summary","files","test_commands","estimated_incremental_cost_brl","production_mutation_required","blocked_reason"]) &&
    result.agent === agent && bounded(result.summary, 500) &&
    Array.isArray(result.files) && result.files.length <= 8 &&
    result.files.every(file => exactKeys(file, ["path","find","content"]) &&
      bounded(file.path, 240) && bounded(file.find, 100000) && bounded(file.content, 100000)) &&
    Array.isArray(result.test_commands) && result.test_commands.length <= 3 &&
    result.test_commands.every(command => commands.includes(command)) &&
    result.estimated_incremental_cost_brl === 0 &&
    result.production_mutation_required === false && bounded(result.blocked_reason, 240);
}

export async function sendGeminiRequest(request, apiKey, timeoutMs, fetcher = fetch) {
  if (!apiKey) throw Error("Gemini key unavailable");
  // No URL supplied by model, no tools, no redirects or retries, no key in URL.
  return fetcher(GEMINI_URL, {
    method: "POST", redirect: "error",
    headers: { "x-goog-api-key": apiKey, "content-type": "application/json" },
    body: JSON.stringify(request), signal: AbortSignal.timeout(timeoutMs),
  });
}
