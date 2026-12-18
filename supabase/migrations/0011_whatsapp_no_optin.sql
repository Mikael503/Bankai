-- Migration 0011 : les relances WhatsApp ne demandent plus d'accord préalable.
-- Un responsable est joignable dès que l'école a enregistré un numéro valide.
-- Seul un refus explicite (réponse STOP/ARRET/DESABONNER ou désinscription
-- saisie par l'école) bloque les envois : le parent est alors marqué
-- whatsapp_consent = false et conserve son événement de retrait.
--
-- Les responsables existants qui n'ont jamais refusé sont donc réactivés,
-- et la valeur par défaut des nouveaux responsables devient true.
-- À exécuter dans l'éditeur SQL Supabase après 0010_parent_access.sql.

update guardians g
set whatsapp_consent = true,
    consent_date = coalesce(g.consent_date, current_date)
where g.whatsapp_consent = false
  and not exists (
    select 1
    from consent_events e
    where e.guardian_id = g.id
      and e.action = 'withdrawn'
  );

alter table guardians
  alter column whatsapp_consent set default true;

comment on column guardians.whatsapp_consent is
  'true = relances WhatsApp autorisées (défaut) ; false = parent désinscrit (STOP ou déclaration à l''école).';
