-- The website's /live page now signs officers in with their own account, so
-- the app-approved pairing code (and its quiz-host-claim Edge Function) is gone.

drop function if exists public.claim_quiz_host_pairing(uuid, text);
drop function if exists public.approve_quiz_host_pairing(text);
drop function if exists public.create_quiz_host_pairing();
drop table if exists public.quiz_host_pairings;
