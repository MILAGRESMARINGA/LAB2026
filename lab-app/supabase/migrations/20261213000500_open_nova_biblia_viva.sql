-- Catalog only. The approved edition stays hidden until the full verified corpus is imported.
ALTER TABLE public.lab_bible_edition_availability
 DROP CONSTRAINT lab_bible_edition_availability_rights_status_check,
 ADD CONSTRAINT lab_bible_edition_availability_rights_status_check
 CHECK (rights_status IN ('pending','public_domain','licensed','open_license')),
 ADD CONSTRAINT lab_bible_edition_availability_onbv_open_source_check CHECK (
  rights_status <> 'open_license'
  OR (code='ONBV' AND NOT requires_auth AND rights_evidence_url IS NOT NULL)
 );

INSERT INTO public.lab_bible_editions(code,title,language_code,attribution,source_url,license_label)
VALUES (
 'ONBV','Biblica® Open Nova Bíblia Viva™','pt',
 'Copyright © 2007, 2010 by Biblica, Inc. “Biblica” é uma marca registrada na Oficina de Patentes e Marcas dos Estados Unidos por Biblica, Inc. Usado com permissão.',
 'https://open.bible/bibles/biblica-open-nova-b%C3%ADblia-viva-2007',
 'Creative Commons Atribuição-CompartilhaIgual 4.0 Internacional (CC BY-SA 4.0)'
);

INSERT INTO public.lab_bible_edition_availability
 (code,title,display_order,available,requires_auth,license_label,rights_status,rights_evidence_url,content_ready)
VALUES (
 'ONBV','Biblica® Open Nova Bíblia Viva™',10,false,false,
 'Copyright © 2007, 2010 by Biblica, Inc. · CC BY-SA 4.0',
 'open_license','https://open.bible/bibles/biblica-open-nova-b%C3%ADblia-viva-2007',false
);
