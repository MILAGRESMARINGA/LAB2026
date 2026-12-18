export interface VerseComment {verse:number; observation:string; interpretation:string; limit:string}
export interface ChapterExposition {
 version:string;
 chapter_id:string;
 edition:"ONBV";
 thesis:string;
 summary:string;
 reading_method:string;
 movements:{title:string; start:number; end:number; explanation:string}[];
 observations:{verse:number; insight:string}[];
 biblical_theology:string;
 doctrines:{title:string; verse:number; teaching:string; limit:string}[];
 interpretive_care:string;
 questions:string[];
 exercise:string;
 comments:VerseComment[];
}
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
 exposition?:ChapterExposition;
}
export const DAILY_BREAD_VERSION: number;
export const DAILY_BREAD_SOURCES: Readonly<Record<string,{title:string; authors:string; url:string}>>;
export const EXPOSITION_VERSION: string;
export const DAILY_BREAD_EXPOSITION_SCHEMA: Record<string,unknown>;
export const VERSE_COMMENTS_SCHEMA: Record<string,unknown>;
export function validChapterExposition(value:unknown,chapterId?:string,expected?:number[]):value is ChapterExposition;
export const DAILY_BREAD_SCHEMA: Record<string,unknown>;
export function validDailyBread(value:unknown,chapterId?:string): value is DailyBread;
