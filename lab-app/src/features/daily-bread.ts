import { DAILY_BREAD_VERSION, validDailyBread, type DailyBread } from "../../supabase/functions/study-generate/daily-bread-schema.mjs";
import { bibleReferenceById } from "../domain/bible-navigation";
import { supabase } from "../lib/supabase";

export type DailyBreadResult = { kind: "ready"; study: DailyBread } | { kind: "sign-in" } | { kind: "pending" };

export async function loadDailyBread(chapterId: string, signal: AbortSignal): Promise<DailyBreadResult> {
 const reference = bibleReferenceById(chapterId);
 if (!supabase) throw Error("O Pão Diário está indisponível no momento.");
 const client = supabase;
 const book = reference.bookIndex + 1;
 const find = async () => {
  const { data, error } = await client.from("chapter_daily_bread").select("schema_version,study")
   .eq("book_id", book).eq("chapter_number", reference.chapter).abortSignal(signal).maybeSingle();
  if (error) throw Error("Não foi possível consultar o Pão Diário.");
  return data?.schema_version === DAILY_BREAD_VERSION && validDailyBread(data.study) ? data.study : null;
 };
 const cached = await find();
 if (cached) return {kind:"ready",study:cached};
 signal.throwIfAborted();

 const session = await client.auth.getSession();
 if (session.error) throw Error("Não foi possível verificar sua sessão.");
 if (!session.data.session) return {kind:"sign-in"};
 signal.throwIfAborted();
 const { data, error } = await client.functions.invoke("study-generate", {
  body: {mode:"daily_bread",book_id:book,chapter_number:reference.chapter}, signal,
 });
 if (error) {
  if (error.context?.status === 429) throw Error("O limite de novos estudos de hoje foi atingido. Estudos já salvos continuam disponíveis.");
  if (error.context?.status === 502) throw Error("O estudo ainda não passou pela validação. Você pode tentar novamente.");
  throw Error("Não foi possível preparar o estudo agora.");
 }
 if (validDailyBread(data?.study)) return {kind:"ready",study:data.study};
 if (data?.pending === true) return {kind:"pending"};
 throw Error("O estudo recebido está incompleto.");
}
