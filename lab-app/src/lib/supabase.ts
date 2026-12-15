/// <reference types="vite/client" />
import {createClient} from "@supabase/supabase-js";
const url=import.meta.env.VITE_SUPABASE_URL;
const anon=import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase=url&&anon?createClient(url,anon):null;

// A WhatsApp recovery session stays in memory until the password has been replaced.
export function createIsolatedAuthClient(){
 return url&&anon?createClient(url,anon,{auth:{
  persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:"labgame-whatsapp-access"
 }}):null;
}
