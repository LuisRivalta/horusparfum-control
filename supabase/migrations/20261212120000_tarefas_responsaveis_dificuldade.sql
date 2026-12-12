-- Quem pegou a tarefa (texto livre, nomes separados por vírgula) e dificuldade, para o cartão que gira.

alter table public.tarefas
  add column if not exists responsaveis text,
  add column if not exists dificuldade text check (dificuldade in ('facil', 'media', 'dificil'));
