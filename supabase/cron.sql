-- Veille d'alternance automatique : appelle la fonction « veille » trois fois par jour, sans ouvrir l'app.
-- À exécuter une fois dans Supabase > SQL Editor, APRÈS :
--   supabase secrets set VEILLE_CRON_SECRET=<une longue chaîne aléatoire>
--   supabase functions deploy veille --no-verify-jwt
-- Remplace les deux valeurs entre <> ci-dessous (la même chaîne aléatoire que VEILLE_CRON_SECRET).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Secrets rangés dans le coffre Supabase (Vault), pas en clair dans la tâche planifiée.
select vault.create_secret('https://<REF-DU-PROJET>.supabase.co', 'project_url');
select vault.create_secret('<VEILLE_CRON_SECRET>', 'veille_cron_secret');

-- 11 h et 16 h UTC = 12 h et 17 h à Paris (13 h, 18 h en heure d'été).
select cron.schedule(
  'veille-alternance',
  '0 11,16 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/veille',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'veille_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

-- 6 h UTC = 7 h à Paris : veille + e-mail « Top 5 du jour » (si RESEND_API_KEY est configuré).
select cron.schedule(
  'veille-alternance-matin',
  '0 6 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/veille',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'veille_cron_secret')
    ),
    body := '{"digest": true}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

-- Vérifier : select * from cron.job;  historique : select * from cron.job_run_details order by start_time desc limit 10;
-- Lancer tout de suite (test) : copier le « select net.http_post(...) » ci-dessus et l'exécuter seul.
-- Arrêter : select cron.unschedule('veille-alternance'); select cron.unschedule('veille-alternance-matin');
