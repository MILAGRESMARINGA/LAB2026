import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import edition from '../src/data/onbv.json';
import {CHAPTERS} from '../src/domain/canon';
import {
 AGRICULTURAL_CAUTION,AGRICULTURAL_CYCLE,BIBLICAL_CALENDAR_CAUTION,BIBLICAL_FEASTS,BIBLICAL_MONTHS,
 CHAPTER_SYNCHRONISMS,culturalContextForChapter,
} from '../src/domain/biblical-cultural-context';

describe('contextual biblical calendar, harvests and synchronisms',()=>{
 it('has twelve numbered months, warns of intercalation, and does not conflate modern and ancient dates',()=>{
  expect(BIBLICAL_MONTHS.map(item=>item.number)).toEqual(Array.from({length:12},(_,i)=>i+1));
  expect(BIBLICAL_CALENDAR_CAUTION).toContain('Adar I e Adar II');
  expect(BIBLICAL_CALENDAR_CAUTION).toContain('não uma conversão');
  expect(BIBLICAL_MONTHS[3].note).toContain('não o chama de Tamuz');
 });
 it('keeps all seven annual observances distinct and does not present Trumpets as a confirmed future fulfillment',()=>{
  expect(BIBLICAL_FEASTS).toHaveLength(7);
  expect(new Set(BIBLICAL_FEASTS.map(item=>item.id)).size).toBe(7);
  expect(culturalContextForChapter('3:23').feasts).toHaveLength(7);
  expect(culturalContextForChapter('44:2').feasts.map(item=>item.id)).toEqual(['weeks']);
  expect(BIBLICAL_FEASTS.find(item=>item.id==='trumpets')?.evidence).toBe('open');
 });
 it('finds directly anchored harvests and kings rather than inferring them for an entire book',()=>{
  expect(culturalContextForChapter('8:1').agriculture.map(item=>item.id)).toEqual(['barley']);
  expect(culturalContextForChapter('8:2').agriculture.map(item=>item.id)).toEqual(['barley','wheat']);
  expect(culturalContextForChapter('8:4').agriculture).toEqual([]);
  expect(culturalContextForChapter('12:22').synchronisms.map(item=>item.id)).toEqual(['huldah-josiah','zephaniah-josiah']);
  expect(culturalContextForChapter('12:21').synchronisms).toEqual([]);
  expect(AGRICULTURAL_CAUTION).toContain('altitude');
 });
 it('preserves uncertain dates and distinguishes Micaiah from Micah',()=>{
  expect(culturalContextForChapter('10:2').synchronisms[0].description).toContain('dois anos de reinado de Is-Bosete');
  expect(culturalContextForChapter('29:1').synchronisms[0].evidence).toBe('uncertain');
  expect(culturalContextForChapter('31:1').synchronisms[0].evidence).toBe('uncertain');
  expect(culturalContextForChapter('11:22').synchronisms[0].description).toContain('não deve ser confundido');
 });
 it('contains only canonical chapter anchors and ignores malformed/unavailable chapter identifiers',()=>{
  const ids=new Set(CHAPTERS.map(chapter=>chapter.id));
  const references=[
   ...BIBLICAL_MONTHS.flatMap(item=>item.references),
   ...BIBLICAL_FEASTS.flatMap(item=>[...item.old,...item.new]),
   ...AGRICULTURAL_CYCLE.flatMap(item=>item.references),
   ...CHAPTER_SYNCHRONISMS.flatMap(item=>item.references),
  ];
  expect(references.every(reference=>ids.has(reference.chapterId)&&reference.citation.length>0)).toBe(true);
  const books=new Map<string,{parts:{verse?:number}[]}[][]>();
  for(const reference of references){
   const [book,chapter]=reference.chapterId.split(':').map(Number);
   const bookId=edition.books[book-1].id;
   if(!books.has(bookId))books.set(bookId,JSON.parse(readFileSync(new URL(`../public/bible/onbv/${bookId}.json`,import.meta.url),'utf-8')));
   const citation=reference.citation.match(/ (\d+)(?:\.([\d,–]+))?$/);
   expect(citation,reference.citation).not.toBeNull();
   expect(Number(citation![1]),reference.citation).toBe(chapter);
   const verseMarkers=new Set(books.get(bookId)![chapter-1].flatMap(block=>block.parts.flatMap(part=>part.verse??[])));
   for(const verse of (citation![2]??'').match(/\d+/g)??[])expect(verseMarkers.has(Number(verse)),reference.citation).toBe(true);
  }
  for(const invalid of ['0:1','66:23','1:01','1:999','nope'])expect(culturalContextForChapter(invalid)).toEqual({months:[],feasts:[],agriculture:[],synchronisms:[]});
 });
});
