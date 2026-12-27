import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { validDailyBread, validChapterExposition } from "../../supabase/functions/study-generate/daily-bread-schema.mjs";

const read = relative => JSON.parse(readFileSync(new URL(relative, import.meta.url), "utf8"));
const seeds = new URL("../sql/seeds/", import.meta.url);
const file = "daily-bread-stage-058.json";
const rows = read(`../sql/seeds/${file}`);
const plan = read("../../src/domain/historical-plan-2027.json");
const books = read("../../src/data/onbv.json").books;
const ids = rows.map(row => `${row.book_id}:${row.chapter_number}`);
function markerNumbers(bookId, chapterNumber) {
  const chapter = read(`../../public/bible/onbv/${books[bookId - 1].id}.json`)[chapterNumber - 1];
  return [...new Set(chapter.flatMap(part => part.parts ?? []).map(part => part.verse).filter(Number.isInteger))];
}

test("Dia 58 preserva a Jornada Histórica, sem substituir estudos dos dias anteriores", () => {
  assert.deepEqual(ids, ["3:21", "3:22", "19:58", "41:9"]);
  assert.deepEqual(ids, plan[57].flat());
  const earlierIds = new Set(plan.slice(0, 57).flat(2));
  for (const id of ids) assert.ok(!earlierIds.has(id), `${id} já pertence a outra etapa`);
  for (const filename of readdirSync(seeds).filter(name => /^daily-bread-stage-\d{3}\.json$/.test(name) && name < file)) {
    const previous = read(`../sql/seeds/${filename}`);
    for (const row of previous) assert.ok(!ids.includes(`${row.book_id}:${row.chapter_number}`), `duplicação em ${filename}`);
  }
});

test("Dia 58 cobre os 118 marcadores da ONBV e mantém exposição autoral completa", () => {
  const counts = [];
  for (const { book_id, chapter_number, study } of rows) {
    const id = `${book_id}:${chapter_number}`;
    const expected = markerNumbers(book_id, chapter_number);
    counts.push(expected.length);
    assert.ok(validDailyBread(study, id), id);
    assert.ok(validChapterExposition(study.exposition, id, expected), id);
    assert.equal(new Set(study.exposition.comments.map(comment => comment.observation)).size, expected.length);
    assert.equal(new Set(study.exposition.comments.map(comment => comment.interpretation)).size, expected.length);
    assert.ok(study.historical_sources.every(source => source.insight.includes("não consultada")), "não atribuir consulta externa não realizada");
    for (const connection of study.connections) {
      const markers = markerNumbers(connection.book_id, connection.chapter);
      for (let marker = connection.start; marker <= connection.end; marker++) assert.ok(markers.includes(marker));
    }
  }
  assert.deepEqual(counts, [24, 33, 11, 50]);
  assert.equal(counts.reduce((sum, n) => sum + n, 0), 118);
});

test("Dia 58 usa o publicador atômico existente e bloqueia sobrescrita de estudo divergente", () => {
  const publisher = fileURLToPath(new URL("../build-daily-bread-stage.mjs", import.meta.url));
  const sql = execFileSync(process.execPath, [publisher, "58"], { encoding: "utf8" });
  assert.match(sql, /DO \$editorial_stage\$/);
  assert.match(sql, /ON CONFLICT \(book_id,chapter_number\) DO UPDATE/);
  assert.match(sql, /current_study\.study = \(excluded\.study - 'exposition'\)/);
  assert.match(sql, /Conflito com conteúdo já existente: lote não publicado/);
  assert.match(sql, /Capítulos ou referências fora da ONBV: lote não publicado/);
});
