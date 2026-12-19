import {createLocalAccount} from "./local-auth-fixture.mjs";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { createClient } from "@supabase/supabase-js";

const population = 500;
const concurrency = 16;
assert.equal(process.env.LAB_DISPOSABLE_SUPABASE, "true", "Use a disposable local Supabase stack");

const envPath = process.env.LAB_SUPABASE_LOCAL_ENV_FILE || "/tmp/labgame-supabase-ci.env";
const local = Object.fromEntries(readFileSync(envPath, "utf8").split(/\r?\n/)
  .filter(line => /^[A-Z_]+=/.test(line))
  .map(line => {
    const separator = line.indexOf("=");
    return [line.slice(0, separator), line.slice(separator + 1).trim().replace(/^["']|["']$/g, "")];
  }));
assert.match(local.API_URL || "", /^http:\/\/(?:127\.0\.0\.1|localhost):54321\/?$/, "Loopback Supabase API only");
const anonymousKey = local.ANON_KEY || local.PUBLISHABLE_KEY;
const serviceKey = local.SERVICE_ROLE_KEY || local.SECRET_KEY;
assert.ok(anonymousKey && serviceKey, "Local-only Supabase keys are required");

const authOptions = { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false };
const admin = createClient(local.API_URL, serviceKey, { auth: authOptions });
const client = (transport = fetch) => createClient(local.API_URL, anonymousKey, {
  auth: authOptions,
  global: { fetch: transport },
});
const run = randomBytes(5).toString("hex");
const cases = [
  { name: "Somente leitura", city: "", state: "", readingOnly: true },
  { name: "Liga regional", city: "São Luís", state: "MA" },
  { name: "Consentimento e correção", city: "Maringá", state: "PR", validateConsent: true },
  { name: "Resposta perdida e reenvio", city: "João Pessoa", state: "PB", retryWrite: true },
  { name: "Sessão encerrada e retorno", city: "", state: "RS", signInAgain: true },
];
const ids = new Set();
const completed = Object.fromEntries(cases.map(({ name }) => [name, 0]));
const durations = [];
const failures = [];
let cleanupFailures = 0;

function expectData(response, operation) {
  if (response.error) {
    const kind = response.error.code || response.error.status || "unknown";
    throw new Error(`${operation} (${kind})`);
  }
  return response.data;
}

async function runProfile(index) {
  const scenario = cases[index % cases.length];
  const number = String(index + 1).padStart(3, "0");
  const email = `simulation-${run}-${number}@example.test`;
  const password = `Lab-${randomBytes(18).toString("base64url")}-9a!`;
  const provisioned = expectData(await createLocalAccount(admin,{
    email, password,
  }), "Criar conta sintética");
  const id = provisioned.user.id;
  assert.ok(!ids.has(id), "ID Auth repetido");
  ids.add(id);

  let dropNextProfileResponse = scenario.retryWrite;
  let droppedProfileResponse = false;
  const reader = client(async (input, init) => {
    const response = await fetch(input, init);
    const path = new URL(typeof input === "string" || input instanceof URL ? input : input.url).pathname;
    if (dropNextProfileResponse && path === "/rest/v1/lab_member_profiles" && init?.method === "POST" && response.ok) {
      dropNextProfileResponse = false;
      await response.arrayBuffer();
      droppedProfileResponse = true;
      throw new DOMException("Resposta gravada, mas não entregue nesta simulação", "AbortError");
    }
    return response;
  });

  const started = performance.now();
  const signIn = async () => {
    const result = expectData(await reader.auth.signInWithPassword({ email, password }), "Entrar");
    assert.ok(result.session && result.user?.id === id, "Sessão sem correspondência com o perfil");
  };
  await signIn();

  const fullName = `Leitor ${["René", "Lúcia", "João", "Iara", "Cecília"][index % 5]} ${number}`;
  const profile = { user_id: id, full_name: fullName, profession: "Simulação LABGAME" };
  const saveProfile = () => reader.from("lab_member_profiles").upsert(profile, { onConflict: "user_id" });
  const firstSave = await saveProfile();
  if (scenario.retryWrite) {
    assert.ok(firstSave.error && droppedProfileResponse, "A perda controlada da resposta não foi observada");
    expectData(await saveProfile(), "Reenviar perfil");
  } else {
    expectData(firstSave, "Salvar perfil");
  }

  if (scenario.signInAgain) {
    expectData(await reader.auth.signOut({ scope: "local" }), "Encerrar sessão simulada");
    const result = expectData(await reader.auth.getSession(), "Consultar sessão encerrada");
    assert.equal(result.session, null);
    await signIn();
  }
  const stored = expectData(await reader.from("lab_member_profiles").select("full_name").eq("user_id", id).single(),
    "Ler perfil persistido");
  assert.equal(stored.full_name, fullName);

  const journey = expectData(await reader.rpc("lab_v2_start", { p_plan_length: 365 }),
    "Iniciar jornada");
  assert.equal(journey.status, "active");
  assert.ok(journey.run_id, "A jornada deve ter ID próprio");

  const ranking = (p_action, p_data = {}) => reader.rpc("lab_cup", { p_action, p_data });
  const alias = `Lab ${run} ${number}`;
  const enrollment = { alias, country: "BR", state: scenario.state, city: scenario.city, consent: true };
  if (scenario.validateConsent) {
    const invalid = await ranking("enroll", { ...enrollment, consent: false });
    assert.equal(invalid.error?.code, "P0001", "A falta de consentimento deve ser rejeitada");
  }
  if (!scenario.readingOnly) {
    expectData(await ranking("enroll", enrollment), "Inscrever no ranking");
  }
  const state = expectData(await ranking("home"), "Consultar inscrição");
  assert.equal(state.me?.alias ?? null, scenario.readingOnly ? null : alias);
  completed[scenario.name] += 1;
  durations.push(performance.now() - started);
}

let next = 0;
const simulationStarted = performance.now();
await Promise.all(Array.from({ length: concurrency }, async () => {
  while (next < population) {
    const index = next++;
    try {
      await runProfile(index);
    } catch (error) {
      // Do not log request payloads, Auth tokens or raw error bodies.
      failures.push({ profile: index + 1, reason: String(error.message).split("\n")[0].slice(0, 120) });
    }
  }
}));

const elapsedSeconds = Math.round((performance.now() - simulationStarted) / 100) / 10;
const sorted = durations.sort((a, b) => a - b);
const p95 = sorted.length ? Math.round(sorted[Math.ceil(sorted.length * 0.95) - 1]) : null;
const cleanupQueue = [...ids];
await Promise.all(Array.from({ length: concurrency }, async () => {
  for (let id = cleanupQueue.pop(); id; id = cleanupQueue.pop()) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) cleanupFailures += 1;
  }
}));
const summary = {
  requested: population, uniqueAuthIds: ids.size, simultaneousWorkers: concurrency,
  completed, failed: failures.length, cleanupFailures, elapsedSeconds, p95ScenarioMs: p95,
};
console.log(JSON.stringify(summary, null, 2));
for (const failure of failures.slice(0, 12)) console.error(failure);
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = Object.entries(completed).map(([scenario, count]) => `| ${scenario} | ${count}/100 |`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `## Simulação de perfis fictícios\n\n${ids.size} IDs únicos · ${concurrency} fluxos em paralelo · ${elapsedSeconds}s · ${failures.length} falhas · ${cleanupFailures} falhas de limpeza\n\n`
    + "| Cenário | Concluídos |\n|---|---:|\n" + rows.join("\n")
    + `\n\nP95 do fluxo depois da criação da conta: ${p95 ?? "indisponível"} ms.\n`
    + "\nIDs provisionados pelo Auth local com confirmação prévia. O teste não mede entrega de e-mail ou capacidade em produção.\n");
}
assert.equal(ids.size, population, "Todos os IDs Auth devem ser únicos");
assert.equal(failures.length, 0, "Todos os fluxos precisam terminar");
assert.equal(cleanupFailures, 0, "Todas as contas fictícias devem ser removidas");
