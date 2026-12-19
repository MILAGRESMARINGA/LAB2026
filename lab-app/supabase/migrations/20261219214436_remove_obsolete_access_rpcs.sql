-- Retire the superseded RPCs without altering the migrations that created them.
DROP FUNCTION IF EXISTS public.lab_access_start_contact(text,text,text,inet);
DROP FUNCTION IF EXISTS public.lab_access_verify_contact(uuid,text);
DROP FUNCTION IF EXISTS public.lab_access_lookup_phone(text);
DROP FUNCTION IF EXISTS public.lab_cpf_linked(uuid);
