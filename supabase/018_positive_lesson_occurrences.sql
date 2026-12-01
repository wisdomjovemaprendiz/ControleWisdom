begin;

alter table public.occurrences
  drop constraint occurrences_codes_check,
  add constraint occurrences_codes_check check (
    codes <@ array[
      'phone', 'talk', 'lateness', 'interruption', 'task', 'materials',
      'respect', 'conflict', 'participation', 'equipment', 'support',
      'collaboration', 'active_participation', 'peer_support', 'punctuality',
      'task_autonomy', 'learning_progress', 'initiative',
      'respectful_listening', 'constructive_feedback'
    ]::text[]
  );

commit;
