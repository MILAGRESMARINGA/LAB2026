-- Keep the existing eligibility checks and reading guard on the primary Bible edition.

CREATE OR REPLACE FUNCTION public.lab_v2_prepare_study_generation(
  p_user_id uuid,
  p_journey_day smallint,
  p_layer smallint
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_run public.lab_v2_runs%ROWTYPE;
  v_layer public.lab_v2_study_layers%ROWTYPE;
  v_completed integer;
  v_refs text[];
  v_chapters jsonb;
BEGIN
  IF p_user_id IS NULL
     OR p_journey_day NOT BETWEEN 1 AND 366
     OR p_layer NOT BETWEEN 1 AND 3 THEN
    RETURN jsonb_build_object('status', 'invalid_request');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.lab_v2_release_controls c
     WHERE c.singleton = true AND c.enabled = true
  ) THEN
    RETURN jsonb_build_object('status', 'unavailable');
  END IF;

  SELECT r.* INTO v_run
    FROM public.lab_v2_runs r
   WHERE r.user_id = p_user_id AND r.status = 'active'
   ORDER BY r.started_at DESC, r.id DESC
   LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'unavailable');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.lab_v2_stages s
     WHERE s.run_id = v_run.id
       AND s.day_number = p_journey_day
       AND s.completed_at IS NOT NULL
  ) THEN
    RETURN jsonb_build_object('status', 'reading_required');
  END IF;

  SELECT l.* INTO v_layer
    FROM public.lab_v2_study_layers l
   WHERE l.layer = p_layer;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid_request');
  END IF;

  SELECT count(*)::integer INTO v_completed
    FROM public.lab_v2_stages s
   WHERE s.run_id = v_run.id AND s.completed_at IS NOT NULL;
  IF v_completed < v_layer.minimum_completed_days THEN
    RETURN jsonb_build_object('status', 'layer_locked');
  END IF;

  SELECT pg_catalog.array_agg(p.chapter_id ORDER BY p.slot),
         pg_catalog.jsonb_agg(
           pg_catalog.jsonb_build_object(
             'chapter_id', p.chapter_id,
             'verses', COALESCE((
               SELECT pg_catalog.jsonb_agg(
                 pg_catalog.jsonb_build_object(
                   'verse_number', v.verse_number,
                   'text', v.verse_text
                 ) ORDER BY v.verse_number
               )
                 FROM public.lab_bible_verses v
                WHERE v.edition = 'ONBV'
                  AND v.chapter_id = p.chapter_id
             ), '[]'::jsonb)
           ) ORDER BY p.slot
         )
    INTO v_refs, v_chapters
    FROM public.lab_v2_plan_chapters p
   WHERE p.plan_length = v_run.plan_length
     AND p.day_number = p_journey_day;

  IF COALESCE(pg_catalog.cardinality(v_refs), 0) NOT BETWEEN 1 AND 4
     OR pg_catalog.jsonb_array_length(COALESCE(v_chapters, '[]'::jsonb))
          <> pg_catalog.cardinality(v_refs)
     OR EXISTS (
       SELECT 1
         FROM pg_catalog.jsonb_array_elements(COALESCE(v_chapters, '[]'::jsonb)) AS c
        WHERE pg_catalog.jsonb_array_length(c->'verses') = 0
     ) THEN
    RETURN jsonb_build_object('status', 'source_unavailable');
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'status', 'prepared',
    'source_edition', 'ONBV',
    'run_id', v_run.id,
    'plan_length', v_run.plan_length,
    'journey_key', 'bible-annual',
    'journey_day', p_journey_day,
    'layer', p_layer,
    'layer_title', v_layer.title,
    'layer_audience', v_layer.audience,
    'layer_description', v_layer.description,
    'completed_days', v_completed,
    'chapter_refs', pg_catalog.to_jsonb(v_refs),
    'chapters', v_chapters
  );
END;
$fn$;

COMMENT ON FUNCTION public.lab_v2_prepare_study_generation(uuid, smallint, smallint) IS
  'Returns the authorized plan chapters and ONBV verse text for an unlocked study layer.';

CREATE OR REPLACE FUNCTION public.lab_chapter_minimum_read_seconds(p_chapter_id text)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $fn$
DECLARE
  v_verse_count integer;
  v_word_count integer;
BEGIN
  SELECT count(*)::integer,
         COALESCE(
           sum(array_length(regexp_split_to_array(btrim(v.verse_text), '[[:space:]]+'), 1))
             FILTER (WHERE btrim(v.verse_text) <> ''),
           0
         )::integer
    INTO v_verse_count, v_word_count
    FROM public.lab_bible_verses v
   WHERE v.edition = 'ONBV'
     AND v.chapter_id = p_chapter_id;

  IF v_verse_count < 1 OR v_word_count < 1 THEN
    RAISE EXCEPTION 'Texto bíblico indisponível para validar a duração da leitura';
  END IF;

  RETURN GREATEST(
    30,
    ceil(v_word_count * 60.0 / 240)::integer,
    v_verse_count * 2
  );
END;
$fn$;
