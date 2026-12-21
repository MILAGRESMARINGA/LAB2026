import { DAILY_BREAD_VERSION, validDailyBread, type DailyBread } from "../../supabase/functions/study-generate/daily-bread-schema.mjs";
import { bibleReferenceById, type BibleReference } from "../domain/bible-navigation";
import { supabase } from "../lib/supabase";

type StudyClient=NonNullable<typeof supabase>;

export type DailyBreadResult = { kind: "ready"; study: DailyBread; editorial?:boolean } | { kind: "sign-in" } | { kind: "pending" } | { kind:"provider-unavailable" };

async function userSignedIn(client:StudyClient,signal:AbortSignal){
 signal.throwIfAborted();
 const session=await client.auth.getSession();
 signal.throwIfAborted();
 if(session.error)throw Error("Não foi possível verificar sua sessão.");
 return Boolean(session.data.session);
}

async function querySavedDailyBread(client:StudyClient,reference:BibleReference,signal:AbortSignal){
 const {data,error}=await client.from("chapter_daily_bread").select("schema_version,study,source_kind")
  .eq("book_id",reference.bookIndex+1).eq("chapter_number",reference.chapter).abortSignal(signal).maybeSingle();
 signal.throwIfAborted();
 if(error)throw Error("Não foi possível consultar o Pão Diário.");
 return data?.schema_version===DAILY_BREAD_VERSION&&validDailyBread(data.study,reference.chapterId)
  ?{study:data.study,editorial:data.source_kind==="editorial"}:null;
}

export async function loadSavedDailyBread(chapterId:string,signal:AbortSignal){
 const reference=bibleReferenceById(chapterId);
 if(!supabase||!await userSignedIn(supabase,signal))return null;
 return querySavedDailyBread(supabase,reference,signal);
}

export async function loadDailyBread(chapterId: string, signal: AbortSignal): Promise<DailyBreadResult> {
 const reference = bibleReferenceById(chapterId);
 if (!supabase) throw Error("O Pão Diário está indisponível no momento.");
 const client = supabase;
 // The saved study cache is protected by the same reader permissions as the chapter.
 if(!await userSignedIn(client,signal))return {kind:"sign-in"};
 const cached=await querySavedDailyBread(client,reference,signal);
 if(cached)return {kind:"ready",...cached};

 const book=reference.bookIndex+1;
 const { data, error } = await client.functions.invoke("study-generate", {
  body: {mode:"daily_bread",book_id:book,chapter_number:reference.chapter}, signal,
 });
 signal.throwIfAborted();
 if (error) {
  const detail=await error.context?.json?.().catch(()=>null);
  if (error.context?.status===401&&detail?.error==="authentication_required") return {kind:"sign-in"};
  if (detail?.error==="chapter_not_released") throw Error("Este capítulo ainda não foi liberado na sua Jornada.");
  if (detail?.error==="daily_bread_provider_unconfigured") return {kind:"provider-unavailable"};
  if (error.context?.status === 429) throw Error("O limite de novos estudos de hoje foi atingido. Estudos já salvos continuam disponíveis.");
  if (error.context?.status === 502) throw Error("O estudo ainda não passou pela validação. Você pode tentar novamente.");
  throw Error("Não foi possível preparar o estudo agora.");
 }
 if (validDailyBread(data?.study,chapterId)) return {kind:"ready",study:data.study,editorial:data.source_kind==="editorial"};
 if (data?.pending === true) return {kind:"pending"};
 throw Error("O estudo recebido está incompleto.");
}
