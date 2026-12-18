import type {ApiBibleBook, ApiBibleChapter, ApiBibleChapterLink, ApiBibleResult} from "../domain/api-bible";

async function request<T>(operation: string, signal: AbortSignal, id?: string): Promise<ApiBibleResult<T>> {
 const params = new URLSearchParams({op: operation});
 if (id) params.set("id", id);
 const response = await fetch(`/api/bible?${params}`, {signal, cache: "no-store"});
 const result = await response.json();
 if (!response.ok) throw new Error(result.error || "Não foi possível carregar a leitura.");
 return result as ApiBibleResult<T>;
}

export const listApiBibleBooks = (signal: AbortSignal) => request<ApiBibleBook[]>("books", signal);
export const listApiBibleChapters = (id: string, signal: AbortSignal) => request<ApiBibleChapterLink[]>("chapters", signal, id);
export const readApiBibleChapter = (id: string, signal: AbortSignal) => request<ApiBibleChapter>("chapter", signal, id);

let fumsDeviceId: string | undefined;
let fumsSessionId: string | undefined;
function anonymousId(storage: "localStorage" | "sessionStorage", key: string) {
 const id = crypto.randomUUID();
 try {
  const existing = window[storage].getItem(key);
  if (existing) return existing;
  window[storage].setItem(key, id);
 } catch {/* Use the in-memory identifier when storage is blocked. */}
 return id;
}

export function reportApiBibleView(token: string) {
 fumsDeviceId ??= anonymousId("localStorage", "labgame.apiBible.device");
 fumsSessionId ??= anonymousId("sessionStorage", "labgame.apiBible.session");
 const params = new URLSearchParams({t: token, dId: fumsDeviceId, sId: fumsSessionId});
 const pixel = new Image();
 pixel.referrerPolicy = "no-referrer";
 pixel.src = `https://fums.api.bible/f3?${params}`;
}
