"""Validate the authorized ONBV archive and optionally prepare an atomic psql import."""

import argparse
import csv
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path
import re
from zipfile import ZipFile


SOURCE_SHA256 = "267d74180487f66746543c809727645b5fd8bef5e8ad3841b6a066a7f5f82024"
BOOKS = """
GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO
ECC SOL ISA JER LAM EZE DAN HOS JOE AMO OBA JON MIC NAH HAB ZEP HAG ZEC MAL
MAT MAR LUK JOH ACT ROM 1CO 2CO GAL EPH PHI COL 1TH 2TH 1TI 2TI TIT PHM HEB
JAM 1PE 2PE 1JO 2JO 3JO JUD REV
""".split()
CHAPTERS_PER_BOOK = [
    50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150,
    31, 12, 8, 66, 52, 5, 48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4, 28,
    16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3,
    5, 1, 1, 1, 22,
]
EXPECTED_VERSE_COUNT = 31105
CONNECTOR_BATCH_BYTES = 90000
LINE = re.compile(r"^([A-Z0-9]{3}) ([1-9][0-9]*):([1-9][0-9]*) (.+)$")
STAGING_SQL = r"""\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(hashtextextended('labgame:bible:ONBV', 0));
CREATE TEMPORARY TABLE onbv_release (
 chapter_id text PRIMARY KEY,
 verses jsonb NOT NULL
) ON COMMIT DROP;
\copy onbv_release(chapter_id, verses) FROM STDIN WITH (FORMAT CSV)
"""
PUBLISH_SQL = """DO $verify$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.lab_bible_edition_availability
   WHERE code='ONBV' AND rights_status='open_license' AND NOT requires_auth
     AND rights_evidence_url='https://open.bible/bibles/biblica-open-nova-b%C3%ADblia-viva-2007') THEN
  RAISE EXCEPTION 'Missing ONBV catalog entry and license evidence';
 END IF;
 IF (SELECT count(*) FROM onbv_release) <> 1189
    OR (SELECT sum(jsonb_array_length(verses)) FROM onbv_release) <> 31105
    OR EXISTS (
     SELECT chapter_id FROM public.lab_bible_chapters WHERE edition='KJV'
     EXCEPT SELECT chapter_id FROM onbv_release
    )
    OR EXISTS (
     SELECT chapter_id FROM onbv_release EXCEPT
     SELECT chapter_id FROM public.lab_bible_chapters WHERE edition='KJV'
    ) THEN
  RAISE EXCEPTION 'ONBV does not match the complete LABGAME chapter canon';
 END IF;
 IF EXISTS (SELECT 1 FROM public.lab_bible_chapters
   WHERE edition='ONBV' AND chapter_id NOT IN (SELECT chapter_id FROM onbv_release)) THEN
  RAISE EXCEPTION 'Unexpected existing ONBV chapter';
 END IF;
END;
$verify$;

INSERT INTO public.lab_bible_chapters(edition,chapter_id,book_name,chapter_number,verses)
SELECT 'ONBV',release.chapter_id,canon.book_name,canon.chapter_number,release.verses
FROM onbv_release release JOIN public.lab_bible_chapters canon
 ON canon.edition='KJV' AND canon.chapter_id=release.chapter_id
ON CONFLICT(edition,chapter_id) DO UPDATE SET verses=excluded.verses;

INSERT INTO public.lab_bible_verses(edition,chapter_id,verse_number,verse_text)
SELECT 'ONBV',release.chapter_id,(verse->>'number')::smallint,verse->>'text'
FROM onbv_release release CROSS JOIN LATERAL jsonb_array_elements(release.verses) AS item(verse)
ON CONFLICT(edition,chapter_id,verse_number) DO UPDATE SET verse_text=excluded.verse_text;

DO $verify$
BEGIN
 IF (SELECT count(*) FROM public.lab_bible_chapters WHERE edition='ONBV') <> 1189
    OR (SELECT count(*) FROM public.lab_bible_verses WHERE edition='ONBV') <> 31105 THEN
  RAISE EXCEPTION 'ONBV corpus verification failed';
 END IF;
END;
$verify$;
UPDATE public.lab_bible_edition_availability
 SET content_ready=true, available=true
 WHERE code='ONBV';
DO $finalize$
BEGIN
 IF to_regprocedure('public.lab_finish_onbv_publication()') IS NOT NULL THEN
  PERFORM public.lab_finish_onbv_publication();
 END IF;
END;
$finalize$;
COMMIT;
"""


def parse_corpus(archive_path):
    if sha256(archive_path.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError("ONBV archive SHA-256 differs from the reviewed snapshot")
    chapters = {}
    book_ids = {book: index for index, book in enumerate(BOOKS, start=1)}
    with ZipFile(archive_path) as archive:
        lines = archive.read("poronbv_vpl.txt").decode("utf-8-sig").splitlines()
    for line_number, line in enumerate(lines, start=1):
        if not line:
            continue
        match = LINE.fullmatch(line)
        if not match:
            raise ValueError(f"Invalid verse format on line {line_number}")
        book_code, chapter, verse, verse_text = match.groups()
        book_id = book_ids.get(book_code)
        if book_id is None or int(chapter) > CHAPTERS_PER_BOOK[book_id - 1]:
            raise ValueError(f"Unexpected canonical reference on line {line_number}")
        references = chapters.setdefault((book_id, int(chapter)), [])
        if (int(verse) != len(references) + 1 or not verse_text.strip()
                or any(ord(char) < 32 for char in verse_text)):
            raise ValueError(f"Missing, repeated or invalid verse on line {line_number}")
        references.append({"number": int(verse), "text": verse_text})
    if len(chapters) != sum(CHAPTERS_PER_BOOK):
        raise ValueError("The source omits canonical chapters")
    if sum(map(len, chapters.values())) != EXPECTED_VERSE_COUNT:
        raise ValueError("Unexpected ONBV verse count")
    return chapters


def chapter_manifest(chapters):
    lines = []
    for (book, chapter), verses in sorted(chapters.items()):
        text = "\x1f".join(verse["text"] for verse in verses)
        lines.append(f"{book}:{chapter}:{sha256(text.encode('utf-8')).hexdigest()}")
    return sha256("\n".join(lines).encode("utf-8")).hexdigest()


def connector_sql(payload):
    if "$onbv_data$" in payload or "$onbv_chunk$" in payload:
        raise ValueError("Unexpected SQL delimiter in Bible source")
    digest = sha256(payload.encode("utf-8")).hexdigest()
    return f"""DO $onbv_chunk$
DECLARE
 payload text := $onbv_data${payload}$onbv_data$;
BEGIN
 PERFORM 1 FROM public.lab_bible_edition_availability
 WHERE code='ONBV' AND rights_status='open_license' AND NOT available
   AND NOT content_ready FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ONBV catalog must exist and remain unpublished'; END IF;
 IF encode(sha256(convert_to(payload,'UTF8')),'hex') <> '{digest}' THEN
   RAISE EXCEPTION 'ONBV batch has a corrupted payload';
 END IF;
 INSERT INTO public.lab_bible_chapters(edition,chapter_id,book_name,chapter_number,verses)
 SELECT 'ONBV',incoming.chapter_id,canon.book_name,canon.chapter_number,incoming.verses
 FROM jsonb_to_recordset(payload::jsonb) incoming(chapter_id text,verses jsonb)
 JOIN public.lab_bible_chapters canon
   ON canon.edition='KJV' AND canon.chapter_id=incoming.chapter_id
 ON CONFLICT(edition,chapter_id) DO UPDATE SET verses=excluded.verses;
END;
$onbv_chunk$;
"""


def write_connector_batches(chapters, directory):
    directory.mkdir(parents=True, exist_ok=False)
    batch, size, written = [], 2, 0

    def finish_batch(items, number):
        path = directory / f"load-{number:03d}.sql"
        path.write_text(connector_sql("[" + ",".join(items) + "]"), encoding="utf-8")

    for (book, chapter), verses in sorted(chapters.items()):
        row = json.dumps(
            {"chapter_id": f"{book}:{chapter}", "verses": verses},
            ensure_ascii=False, separators=(",", ":"),
        )
        row_size = len(row.encode("utf-8")) + 1
        if batch and size + row_size > CONNECTOR_BATCH_BYTES:
            written += 1
            finish_batch(batch, written)
            batch, size = [], 2
        batch.append(row)
        size += row_size
    if batch:
        written += 1
        finish_batch(batch, written)

    manifest = chapter_manifest(chapters)
    publish = f"""DO $onbv_publish$
DECLARE
 actual_manifest text;
BEGIN
 PERFORM 1 FROM public.lab_bible_edition_availability
 WHERE code='ONBV' AND rights_status='open_license' AND NOT requires_auth AND NOT available
   AND NOT content_ready AND rights_evidence_url='https://open.bible/bibles/biblica-open-nova-b%C3%ADblia-viva-2007'
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ONBV catalog must exist and remain unpublished'; END IF;
 IF (SELECT count(*) FROM public.lab_bible_chapters WHERE edition='ONBV') <> 1189 THEN
  RAISE EXCEPTION 'Missing or unexpected ONBV chapters';
 END IF;
 IF EXISTS (
  SELECT 1 FROM public.lab_bible_chapters c
  CROSS JOIN LATERAL jsonb_array_elements(c.verses) WITH ORDINALITY AS item(verse, position)
  WHERE c.edition='ONBV' AND (verse->>'number')::integer IS DISTINCT FROM position
 ) THEN RAISE EXCEPTION 'ONBV verse order does not match canonical numbering'; END IF;
 SELECT encode(sha256(convert_to(string_agg(
   c.chapter_id || ':' || encode(sha256(convert_to(chapter.text,'UTF8')),'hex'),
   chr(10) ORDER BY split_part(c.chapter_id,':',1)::integer, c.chapter_number
 ),'UTF8')),'hex') INTO actual_manifest
 FROM public.lab_bible_chapters c CROSS JOIN LATERAL (
   SELECT string_agg(verse->>'text',chr(31) ORDER BY position) AS text
   FROM jsonb_array_elements(c.verses) WITH ORDINALITY AS item(verse,position)
 ) chapter
 WHERE c.edition='ONBV';
 IF actual_manifest IS DISTINCT FROM '{manifest}' THEN
   RAISE EXCEPTION 'ONBV corpus hash differs from the verified source';
 END IF;
 INSERT INTO public.lab_bible_verses(edition,chapter_id,verse_number,verse_text)
 SELECT 'ONBV',c.chapter_id,(verse->>'number')::smallint,verse->>'text'
 FROM public.lab_bible_chapters c CROSS JOIN LATERAL jsonb_array_elements(c.verses) AS item(verse)
 WHERE c.edition='ONBV'
 ON CONFLICT(edition,chapter_id,verse_number) DO UPDATE SET verse_text=excluded.verse_text;
 IF (SELECT count(*) FROM public.lab_bible_verses WHERE edition='ONBV') <> 31105 THEN
  RAISE EXCEPTION 'ONBV verse count differs from the verified source';
 END IF;
 UPDATE public.lab_bible_edition_availability SET content_ready=true, available=true WHERE code='ONBV';
 IF to_regprocedure('public.lab_finish_onbv_publication()') IS NOT NULL THEN
  PERFORM public.lab_finish_onbv_publication();
 END IF;
END;
$onbv_publish$;
"""
    (directory / "publish.sql").write_text(publish, encoding="utf-8")
    print(f"Prepared {written} connector batches under {directory} and manifest {manifest}")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("archive", type=Path)
    cli.add_argument("--output", type=Path, help="Generate release SQL without connecting to a database")
    cli.add_argument("--connector-dir", type=Path, help="Generate limited-size SQL batches for the Supabase connector")
    args = cli.parse_args()
    chapters = parse_corpus(args.archive)
    if args.output:
        rows = StringIO()
        writer = csv.writer(rows, lineterminator="\n")
        for (book, chapter), verses in sorted(chapters.items()):
            writer.writerow((f"{book}:{chapter}", json.dumps(verses, ensure_ascii=False)))
        args.output.write_text(STAGING_SQL + rows.getvalue() + "\\.\n" + PUBLISH_SQL, encoding="utf-8")
    if args.connector_dir:
        write_connector_batches(chapters, args.connector_dir)
    print(f"ONBV verified: {len(BOOKS)} books, {len(chapters)} chapters, {EXPECTED_VERSE_COUNT} verses")


if __name__ == "__main__":
    main()
