-- Privilèges explicitly accordés aux rôles Supabase.
-- Certains projets créés sans les privilèges par défaut ne donnent que REFERENCES/TRUNCATE
-- sur les tables du schéma public : le client authentifié et la clé de service ne peuvent
-- alors ni lire ni écrire, malgré les politiques RLS. RLS reste la seule règle d'accès
-- pour les utilisateurs authentifiés ; la clé de service contourne RLS côté serveur.

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema public
  grant execute on functions to service_role;
