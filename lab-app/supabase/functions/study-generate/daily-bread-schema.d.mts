export interface DailyBread {
 literary_context: {author:string; audience:string; genre:string; setting:string};
 exegesis: {structure:string; terms:{term:string; explanation:string}[]};
 theology:string;
 connections:{book_id:number; chapter:number; start:number; end:number; explanation:string}[];
 historical_sources:{source_id:string; insight:string}[];
 reflection:string;
 tension:string;
 learning:string;
 applications:string[];
 prayer:string;
}
export const DAILY_BREAD_VERSION: number;
export const DAILY_BREAD_SOURCES: Readonly<Record<string,{title:string; authors:string; url:string}>>;
export const DAILY_BREAD_SCHEMA: Record<string,unknown>;
export function validDailyBread(value:unknown): value is DailyBread;
