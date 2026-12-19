-- Civil data, address, profession and existing church fields stay in the private profile.
-- These optional fields do not change authentication, membership or ranking.
ALTER TABLE public.lab_member_profiles
 ADD COLUMN education_level text CHECK (education_level IN (
  'fundamental_incompleto','fundamental_completo','medio_incompleto','medio_completo',
  'tecnico','superior_incompleto','superior_completo','especializacao','mestrado','doutorado','outro'
 )),
 ADD COLUMN qualifications text CHECK (char_length(qualifications)<=500),
 ADD COLUMN independent_groups text CHECK (char_length(independent_groups)<=350),
 ADD CONSTRAINT independent_groups_consent_required CHECK (
  independent_groups IS NULL OR religious_data_consent_at IS NOT NULL
 );
