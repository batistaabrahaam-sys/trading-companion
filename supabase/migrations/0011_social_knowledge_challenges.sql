-- Social Hub, phase 5: Knowledge (concept graph, guides, resources, questions and answers)
-- and Challenges (participation and learning streaks, never money or trading results), plus badges.
-- Rollback: supabase/rollbacks/0011_social_knowledge_challenges.down.sql

-- ---------------------------------------------------------------- badges
create table public.social_badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.social_profiles on delete cascade,
  badge text not null check (badge ~ '^[a-z0-9_]{2,40}$'),
  source_id uuid,
  label text not null default '' check (char_length(label) <= 100),
  earned_at timestamptz not null default now(),
  unique nulls not distinct (user_id, badge, source_id)
);
create index social_badges_user_idx on public.social_badges (user_id, earned_at desc);
alter table public.social_badges enable row level security;
revoke all on public.social_badges from anon, authenticated;
grant select on public.social_badges to authenticated;
create policy social_badges_select on public.social_badges for select to authenticated
  using (social_int.is_member((select auth.uid())) and social_int.can_see(user_id, (select auth.uid())));

-- Gives a badge once and tells its owner.
create function social_int.award(uid uuid, b text, src uuid, lbl text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.social_badges (user_id, badge, source_id, label) values (uid, b, src, lbl)
  on conflict do nothing;
  if found then
    perform social_int.notify(uid, null, 'badge',
      jsonb_strip_nulls(jsonb_build_object('badge', b, 'label', lbl, 'challenge_id', case when b = 'reto_completado' then src end)));
  end if;
end $$;

-- ---------------------------------------------------------------- concepts (the knowledge graph)
create table public.social_concepts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 2 and 60),
  aliases text[] not null default '{}',
  summary text not null check (char_length(summary) between 10 and 400),
  topic text not null check (topic ~ '^[a-z0-9-]{2,32}$'),
  level smallint not null default 1 check (level between 1 and 3),
  entries_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index social_concepts_name_trgm on public.social_concepts using gin (name gin_trgm_ops);
alter table public.social_concepts enable row level security;
revoke all on public.social_concepts from anon, authenticated;
grant select on public.social_concepts to authenticated;
create policy social_concepts_select on public.social_concepts for select to authenticated using (true);

-- leads_to: a suggested learning order; part_of: `from` is a piece of `to`; related: they go together.
create table public.social_concept_links (
  from_id uuid not null references public.social_concepts on delete cascade,
  to_id uuid not null references public.social_concepts on delete cascade,
  relation text not null check (relation in ('leads_to', 'part_of', 'related')),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index social_concept_links_to_idx on public.social_concept_links (to_id);
alter table public.social_concept_links enable row level security;
revoke all on public.social_concept_links from anon, authenticated;
grant select on public.social_concept_links to authenticated;
create policy social_concept_links_select on public.social_concept_links for select to authenticated using (true);

insert into public.social_concepts (slug, name, aliases, summary, topic, level) values
  ('swing-high-low', 'Máximos y mínimos de swing', '{swing high,swing low,puntos de giro}',
   'Puntos de giro del precio: un máximo con velas más bajas a ambos lados o un mínimo con velas más altas a ambos lados. Son la base para leer la estructura.', 'price-action', 1),
  ('estructura-de-mercado', 'Estructura de mercado', '{market structure,estructura}',
   'Secuencia de máximos y mínimos que muestra quién controla el precio: máximos y mínimos crecientes en tendencia alcista y decrecientes en tendencia bajista.', 'price-action', 1),
  ('tendencia', 'Tendencia', '{trend,tendencia alcista,tendencia bajista}',
   'Dirección dominante del precio en una temporalidad. Se mantiene mientras la estructura respeta sus máximos y mínimos.', 'price-action', 1),
  ('mss', 'MSS (Market Structure Shift)', '{market structure shift,choch,change of character,cambio de estructura}',
   'Primera ruptura en contra de la tendencia, normalmente con desplazamiento, que avisa de un posible cambio de dirección.', 'ict', 2),
  ('bos', 'BOS (Break of Structure)', '{break of structure,ruptura de estructura}',
   'Ruptura de un máximo o mínimo de swing a favor de la tendencia. Indica que la estructura actual continúa.', 'price-action', 2),
  ('liquidez', 'Liquidez', '{liquidity}',
   'Órdenes pendientes acumuladas (stops y entradas) por encima de máximos y por debajo de mínimos evidentes. El precio suele ir a buscarlas.', 'ict', 2),
  ('buy-side-liquidity', 'Liquidez compradora (BSL)', '{buy side liquidity,bsl}',
   'Órdenes situadas por encima de máximos previos, como los stops de posiciones cortas y las entradas por ruptura.', 'ict', 2),
  ('sell-side-liquidity', 'Liquidez vendedora (SSL)', '{sell side liquidity,ssl}',
   'Órdenes situadas por debajo de mínimos previos, como los stops de posiciones largas.', 'ict', 2),
  ('barrido-de-liquidez', 'Barrido de liquidez', '{liquidity sweep,stop hunt,sweep}',
   'Movimiento que supera un máximo o un mínimo para activar las órdenes acumuladas y después vuelve al rango.', 'ict', 2),
  ('desplazamiento', 'Desplazamiento', '{displacement}',
   'Movimiento fuerte y rápido de varias velas en una dirección. Suele dejar desequilibrios como los FVG.', 'ict', 2),
  ('fvg', 'Fair Value Gap (FVG)', '{fair value gap,imbalance,desequilibrio}',
   'Hueco de tres velas en el que las mechas de la primera y la tercera no se solapan. Marca una zona de precio poco negociada.', 'ict', 2),
  ('order-block', 'Order Block', '{ob,bloque de órdenes}',
   'Última vela contraria antes de un desplazamiento que rompe estructura. Se estudia como posible zona de reacción.', 'ict', 3),
  ('premium-discount', 'Premium y discount', '{premium,discount,zona cara,zona barata}',
   'División de un rango en dos mitades: por encima del 50 % el precio está caro (premium) y por debajo, barato (discount).', 'ict', 2),
  ('equilibrio', 'Equilibrio (50 %)', '{equilibrium,50%,punto medio}',
   'Punto medio de un rango de swing. Separa la zona premium de la zona discount.', 'ict', 2),
  ('sesiones', 'Sesiones de mercado', '{asia,londres,nueva york,sessions}',
   'Bloques horarios de Asia, Londres y Nueva York. Cada uno tiene su volumen y su comportamiento típico.', 'indices', 1),
  ('kill-zones', 'Kill zones', '{killzone,killzones}',
   'Ventanas horarias de más actividad dentro de las sesiones de Londres y Nueva York, usadas para concentrar el análisis.', 'ict', 3),
  ('gestion-del-riesgo', 'Gestión del riesgo', '{risk management,riesgo}',
   'Reglas que limitan cuánto puedes perder por operación, por día y en total. Protegen el capital por encima de cualquier entrada.', 'risk-management', 1),
  ('stop-loss', 'Stop loss', '{sl,stop}',
   'Nivel en el que se cierra una operación con pérdida para limitar el riesgo. Se define antes de entrar.', 'risk-management', 1),
  ('tamano-de-posicion', 'Tamaño de posición', '{position sizing,lotaje,contratos}',
   'Cantidad de contratos o lotes calculada a partir del riesgo aceptado y la distancia al stop.', 'risk-management', 1),
  ('riesgo-beneficio', 'Relación riesgo/beneficio', '{risk reward,r:r,rr}',
   'Comparación entre la pérdida posible y el objetivo de una operación. Un 1:2 arriesga una unidad para buscar dos.', 'risk-management', 1),
  ('drawdown', 'Drawdown', '{dd,caída de la cuenta}',
   'Caída desde el máximo de una cuenta hasta su mínimo posterior. Mide cuánto ha retrocedido el capital.', 'risk-management', 2),
  ('plan-de-trading', 'Plan de trading', '{trading plan,plan}',
   'Documento con tus mercados, horarios, setups, reglas de riesgo y criterios para no operar.', 'disciplina', 1),
  ('diario-de-trading', 'Diario de trading', '{journal,journaling,bitácora}',
   'Registro de cada operación con el motivo, la ejecución, las emociones y la lección aprendida. Es la base para mejorar con datos propios.', 'journaling', 1),
  ('backtesting', 'Backtesting', '{backtest,prueba histórica}',
   'Probar unas reglas sobre datos históricos para medir cómo se comportan antes de usarlas en real.', 'backtesting', 1),
  ('psicologia-del-trading', 'Psicología del trading', '{psicología,mentalidad,emociones}',
   'Gestión de emociones como el miedo, la euforia o la frustración, que afectan a la ejecución de un plan.', 'psicologia', 1),
  ('fomo', 'FOMO', '{fear of missing out,miedo a quedarse fuera}',
   'Miedo a quedarse fuera que empuja a entrar tarde o sin setup cuando el precio ya se ha movido.', 'psicologia', 1),
  ('revenge-trading', 'Revenge trading', '{operar por venganza}',
   'Operar de forma impulsiva para recuperar una pérdida. Suele romper el plan y aumentar el riesgo.', 'psicologia', 1);

insert into public.social_concept_links (from_id, to_id, relation)
select a.id, b.id, l.rel
from (values
  ('swing-high-low', 'estructura-de-mercado', 'leads_to'),
  ('estructura-de-mercado', 'tendencia', 'related'),
  ('estructura-de-mercado', 'mss', 'leads_to'),
  ('mss', 'bos', 'leads_to'),
  ('bos', 'liquidez', 'leads_to'),
  ('buy-side-liquidity', 'liquidez', 'part_of'),
  ('sell-side-liquidity', 'liquidez', 'part_of'),
  ('liquidez', 'barrido-de-liquidez', 'leads_to'),
  ('barrido-de-liquidez', 'mss', 'related'),
  ('mss', 'desplazamiento', 'related'),
  ('desplazamiento', 'fvg', 'leads_to'),
  ('desplazamiento', 'order-block', 'leads_to'),
  ('equilibrio', 'premium-discount', 'part_of'),
  ('swing-high-low', 'premium-discount', 'leads_to'),
  ('premium-discount', 'fvg', 'related'),
  ('sesiones', 'kill-zones', 'leads_to'),
  ('kill-zones', 'barrido-de-liquidez', 'related'),
  ('plan-de-trading', 'gestion-del-riesgo', 'leads_to'),
  ('stop-loss', 'gestion-del-riesgo', 'part_of'),
  ('tamano-de-posicion', 'gestion-del-riesgo', 'part_of'),
  ('riesgo-beneficio', 'gestion-del-riesgo', 'part_of'),
  ('gestion-del-riesgo', 'drawdown', 'leads_to'),
  ('stop-loss', 'tamano-de-posicion', 'leads_to'),
  ('plan-de-trading', 'diario-de-trading', 'related'),
  ('diario-de-trading', 'backtesting', 'related'),
  ('backtesting', 'plan-de-trading', 'related'),
  ('fomo', 'psicologia-del-trading', 'part_of'),
  ('revenge-trading', 'psicologia-del-trading', 'part_of'),
  ('diario-de-trading', 'psicologia-del-trading', 'related'),
  ('revenge-trading', 'drawdown', 'related')
) as l(f, t, rel)
join public.social_concepts a on a.slug = l.f
join public.social_concepts b on b.slug = l.t;

-- ---------------------------------------------------------------- knowledge entries
create table public.social_knowledge (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.social_profiles on delete cascade,
  kind text not null check (kind in ('guide', 'resource', 'question')),
  title text not null check (char_length(btrim(title)) between 5 and 140),
  body text not null default '' check (char_length(body) <= 20000),
  url text check (url is null or (url ~ '^https://[^\s]+$' and char_length(url) <= 500)),
  topics text[] not null default '{}' check (cardinality(topics) <= 5),
  helpful_count integer not null default 0,
  votes_count integer not null default 0,
  answers_count integer not null default 0,
  accepted_answer_id uuid,
  flags text[] not null default '{}',
  hidden boolean not null default false,
  search tsvector generated always as (
    setweight(to_tsvector('spanish', coalesce(title, '')), 'A') || setweight(to_tsvector('spanish', coalesce(body, '')), 'B')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index social_knowledge_search_idx on public.social_knowledge using gin (search);
create index social_knowledge_topics_idx on public.social_knowledge using gin (topics);
create index social_knowledge_recent_idx on public.social_knowledge (created_at desc);
create index social_knowledge_kind_idx on public.social_knowledge (kind, created_at desc);
create index social_knowledge_author_idx on public.social_knowledge (author_id, created_at desc);
create index social_knowledge_helpful_idx on public.social_knowledge (helpful_count desc, created_at desc);
alter table public.social_knowledge enable row level security;
revoke all on public.social_knowledge from anon, authenticated;
grant select, delete on public.social_knowledge to authenticated;
grant insert (kind, title, body, url, topics) on public.social_knowledge to authenticated;
grant update (title, body, url, topics) on public.social_knowledge to authenticated;

create function social_int.knowledge_visible(author uuid, is_hidden boolean, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select social_int.is_member(viewer) and social_int.can_see(author, viewer)
    and (not is_hidden or author = viewer or social_int.is_staff(viewer))
$$;
create function social_int.can_see_knowledge(entry uuid, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.social_knowledge k
    where k.id = entry and social_int.knowledge_visible(k.author_id, k.hidden, viewer)
  )
$$;

create policy social_knowledge_select on public.social_knowledge for select to authenticated
  using (social_int.knowledge_visible(author_id, hidden, (select auth.uid())));
create policy social_knowledge_insert on public.social_knowledge for insert to authenticated
  with check (social_int.can_act((select auth.uid())));
create policy social_knowledge_update on public.social_knowledge for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy social_knowledge_delete on public.social_knowledge for delete to authenticated
  using (author_id = (select auth.uid()) or social_int.is_staff((select auth.uid())));

create function social_int.knowledge_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  new_account boolean;
  edited boolean := tg_op = 'INSERT' or new.title is distinct from old.title or new.body is distinct from old.body
                    or new.url is distinct from old.url or new.topics is distinct from old.topics;
begin
  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
    if (select count(*) from public.social_knowledge k where k.author_id = new.author_id and k.created_at > now() - interval '10 minutes') >= 3
       or (select count(*) from public.social_knowledge k where k.author_id = new.author_id and k.created_at > now() - interval '1 day') >= 15 then
      raise exception 'social:rate_limited';
    end if;
    if exists (
      select 1 from public.social_knowledge k
      where k.author_id = new.author_id and lower(k.title) = lower(btrim(new.title)) and k.created_at > now() - interval '1 day'
    ) then
      raise exception 'social:duplicate';
    end if;
    new.created_at := now();
    new.helpful_count := 0;
    new.votes_count := 0;
    new.answers_count := 0;
    new.accepted_answer_id := null;
    new.hidden := false;
  end if;
  if edited then
    select p.created_at > now() - interval '24 hours' into new_account from public.social_profiles p where p.id = new.author_id;
    if new_account and (new.url is not null or new.body ~* 'https?://|www\.') then
      raise exception 'social:new_account_links';
    end if;
    if new.kind = 'resource' and new.url is null then
      raise exception 'social:resource_url';
    end if;
    new.title := btrim(new.title);
    new.topics := coalesce((select array_agg(distinct t) from unnest(new.topics) t where t ~ '^[a-z0-9-]{2,32}$'), '{}');
    new.flags := social_int.content_flags(new.title || ' ' || new.body || ' ' || coalesce(new.url, ''));
    if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  end if;
  return new;
end $$;
create trigger social_knowledge_guard before insert or update on public.social_knowledge
  for each row execute function social_int.knowledge_guard();

create function social_int.knowledge_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'guide' then
    perform social_int.award(new.author_id, 'primera_guia', null, 'Primera guía publicada');
  end if;
  return null;
end $$;
create trigger social_knowledge_after after insert on public.social_knowledge
  for each row execute function social_int.knowledge_after();

-- concepts an entry is about (at most 6)
create table public.social_knowledge_concepts (
  entry_id uuid not null references public.social_knowledge on delete cascade,
  concept_id uuid not null references public.social_concepts on delete cascade,
  primary key (entry_id, concept_id)
);
create index social_knowledge_concepts_concept_idx on public.social_knowledge_concepts (concept_id, entry_id);
alter table public.social_knowledge_concepts enable row level security;
revoke all on public.social_knowledge_concepts from anon, authenticated;
grant select, insert, delete on public.social_knowledge_concepts to authenticated;
create policy social_kconcepts_select on public.social_knowledge_concepts for select to authenticated
  using (social_int.can_see_knowledge(entry_id, (select auth.uid())));
create policy social_kconcepts_insert on public.social_knowledge_concepts for insert to authenticated
  with check (exists (select 1 from public.social_knowledge k where k.id = entry_id and k.author_id = (select auth.uid())));
create policy social_kconcepts_delete on public.social_knowledge_concepts for delete to authenticated
  using (exists (select 1 from public.social_knowledge k where k.id = entry_id and k.author_id = (select auth.uid())));

create function social_int.kconcepts_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.social_knowledge_concepts c where c.entry_id = new.entry_id) >= 6 then
    raise exception 'social:limit';
  end if;
  return new;
end $$;
create trigger social_knowledge_concepts_guard before insert on public.social_knowledge_concepts
  for each row execute function social_int.kconcepts_guard();

create function social_int.kconcepts_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.social_concepts set entries_count = entries_count + 1 where id = new.concept_id;
  else
    update public.social_concepts set entries_count = greatest(entries_count - 1, 0) where id = old.concept_id;
  end if;
  return null;
end $$;
create trigger social_knowledge_concepts_after after insert or delete on public.social_knowledge_concepts
  for each row execute function social_int.kconcepts_after();

-- "was this useful?" votes
create table public.social_knowledge_votes (
  entry_id uuid not null references public.social_knowledge on delete cascade,
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  helpful boolean not null,
  created_at timestamptz not null default now(),
  primary key (entry_id, user_id)
);
create index social_knowledge_votes_user_idx on public.social_knowledge_votes (user_id);
alter table public.social_knowledge_votes enable row level security;
revoke all on public.social_knowledge_votes from anon, authenticated;
grant select, delete on public.social_knowledge_votes to authenticated;
grant insert (entry_id, helpful) on public.social_knowledge_votes to authenticated;
grant update (helpful) on public.social_knowledge_votes to authenticated;
create policy social_kvotes_select on public.social_knowledge_votes for select to authenticated
  using (user_id = (select auth.uid()));
create policy social_kvotes_insert on public.social_knowledge_votes for insert to authenticated
  with check (
    user_id = (select auth.uid()) and social_int.can_act((select auth.uid()))
    and social_int.can_see_knowledge(entry_id, (select auth.uid()))
    and not exists (select 1 from public.social_knowledge k where k.id = entry_id and k.author_id = (select auth.uid()))
  );
create policy social_kvotes_update on public.social_knowledge_votes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_kvotes_delete on public.social_knowledge_votes for delete to authenticated
  using (user_id = (select auth.uid()));

create function social_int.kvotes_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e uuid := coalesce(new.entry_id, old.entry_id);
  k public.social_knowledge;
begin
  update public.social_knowledge x set
    helpful_count = (select count(*) from public.social_knowledge_votes v where v.entry_id = e and v.helpful),
    votes_count = (select count(*) from public.social_knowledge_votes v where v.entry_id = e)
  where x.id = e
  returning * into k;
  if k.helpful_count >= 10 then
    perform social_int.award(k.author_id, 'util_10', null, '10 votos de «útil» en una aportación');
  end if;
  return null;
end $$;
create trigger social_knowledge_votes_after after insert or update or delete on public.social_knowledge_votes
  for each row execute function social_int.kvotes_after();

-- saved entries (private)
create table public.social_knowledge_saves (
  entry_id uuid not null references public.social_knowledge on delete cascade,
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, entry_id)
);
create index social_knowledge_saves_entry_idx on public.social_knowledge_saves (entry_id);
alter table public.social_knowledge_saves enable row level security;
revoke all on public.social_knowledge_saves from anon, authenticated;
grant select, delete on public.social_knowledge_saves to authenticated;
grant insert (entry_id) on public.social_knowledge_saves to authenticated;
create policy social_ksaves_select on public.social_knowledge_saves for select to authenticated
  using (user_id = (select auth.uid()));
create policy social_ksaves_insert on public.social_knowledge_saves for insert to authenticated
  with check (user_id = (select auth.uid()) and social_int.can_see_knowledge(entry_id, (select auth.uid())));
create policy social_ksaves_delete on public.social_knowledge_saves for delete to authenticated
  using (user_id = (select auth.uid()));

-- answers to questions
create table public.social_knowledge_answers (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.social_knowledge on delete cascade,
  author_id uuid not null references public.social_profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 2 and 5000),
  helpful_count integer not null default 0,
  flags text[] not null default '{}',
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index social_knowledge_answers_entry_idx on public.social_knowledge_answers (entry_id, created_at);
create index social_knowledge_answers_author_idx on public.social_knowledge_answers (author_id, created_at desc);
alter table public.social_knowledge
  add constraint social_knowledge_accepted_fkey foreign key (accepted_answer_id)
  references public.social_knowledge_answers on delete set null;
alter table public.social_knowledge_answers enable row level security;
revoke all on public.social_knowledge_answers from anon, authenticated;
grant select, delete on public.social_knowledge_answers to authenticated;
grant insert (entry_id, body) on public.social_knowledge_answers to authenticated;
grant update (body) on public.social_knowledge_answers to authenticated;
create policy social_kanswers_select on public.social_knowledge_answers for select to authenticated
  using (
    social_int.can_see_knowledge(entry_id, (select auth.uid()))
    and not social_int.blocked(author_id, (select auth.uid()))
    and (not hidden or author_id = (select auth.uid()) or social_int.is_staff((select auth.uid())))
  );
create policy social_kanswers_insert on public.social_knowledge_answers for insert to authenticated
  with check (social_int.can_act((select auth.uid())) and social_int.can_see_knowledge(entry_id, (select auth.uid())));
create policy social_kanswers_update on public.social_knowledge_answers for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy social_kanswers_delete on public.social_knowledge_answers for delete to authenticated
  using (author_id = (select auth.uid()) or social_int.is_staff((select auth.uid())));

create function social_int.kanswers_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  q public.social_knowledge;
  new_account boolean;
begin
  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
    select * into q from public.social_knowledge k where k.id = new.entry_id;
    if q.id is null or q.kind <> 'question' then raise exception 'social:forbidden'; end if;
    if social_int.blocked(q.author_id, new.author_id) then raise exception 'social:blocked'; end if;
    if (select count(*) from public.social_knowledge_answers a where a.author_id = new.author_id and a.created_at > now() - interval '1 hour') >= 20 then
      raise exception 'social:rate_limited';
    end if;
    if exists (
      select 1 from public.social_knowledge_answers a
      where a.author_id = new.author_id and a.body = new.body and a.created_at > now() - interval '10 minutes'
    ) then
      raise exception 'social:duplicate';
    end if;
    new.created_at := now();
    new.helpful_count := 0;
    new.hidden := false;
  elsif new.body is not distinct from old.body then
    return new;
  else
    new.updated_at := now();
  end if;
  select p.created_at > now() - interval '24 hours' into new_account from public.social_profiles p where p.id = new.author_id;
  if new_account and new.body ~* 'https?://|www\.' then raise exception 'social:new_account_links'; end if;
  new.flags := social_int.content_flags(new.body);
  return new;
end $$;
create trigger social_knowledge_answers_guard before insert or update on public.social_knowledge_answers
  for each row execute function social_int.kanswers_guard();

create function social_int.kanswers_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  q public.social_knowledge;
begin
  if tg_op = 'INSERT' then
    update public.social_knowledge set answers_count = answers_count + 1 where id = new.entry_id returning * into q;
    perform social_int.notify(q.author_id, new.author_id, 'answer', jsonb_build_object('entry_id', new.entry_id));
  else
    update public.social_knowledge set answers_count = greatest(answers_count - 1, 0) where id = old.entry_id;
  end if;
  return null;
end $$;
create trigger social_knowledge_answers_after after insert or delete on public.social_knowledge_answers
  for each row execute function social_int.kanswers_after();

create table public.social_answer_votes (
  answer_id uuid not null references public.social_knowledge_answers on delete cascade,
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (answer_id, user_id)
);
create index social_answer_votes_user_idx on public.social_answer_votes (user_id);
alter table public.social_answer_votes enable row level security;
revoke all on public.social_answer_votes from anon, authenticated;
grant select, delete on public.social_answer_votes to authenticated;
grant insert (answer_id) on public.social_answer_votes to authenticated;
create policy social_avotes_select on public.social_answer_votes for select to authenticated
  using (user_id = (select auth.uid()));
create policy social_avotes_insert on public.social_answer_votes for insert to authenticated
  with check (
    user_id = (select auth.uid()) and social_int.can_act((select auth.uid()))
    and exists (
      select 1 from public.social_knowledge_answers a
      where a.id = answer_id and a.author_id <> (select auth.uid())
        and social_int.can_see_knowledge(a.entry_id, (select auth.uid()))
    )
  );
create policy social_avotes_delete on public.social_answer_votes for delete to authenticated
  using (user_id = (select auth.uid()));

create function social_int.avotes_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a uuid := coalesce(new.answer_id, old.answer_id);
begin
  update public.social_knowledge_answers x
  set helpful_count = (select count(*) from public.social_answer_votes v where v.answer_id = a)
  where x.id = a;
  return null;
end $$;
create trigger social_answer_votes_after after insert or delete on public.social_answer_votes
  for each row execute function social_int.avotes_after();

-- The person who asked marks (or unmarks) the answer that solved it.
create function public.social_accept_answer(p_entry uuid, p_answer uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.social_knowledge;
  a public.social_knowledge_answers;
begin
  select * into q from public.social_knowledge k where k.id = p_entry;
  if q.id is null or q.kind <> 'question' or q.author_id <> auth.uid() then raise exception 'social:forbidden'; end if;
  if p_answer is not null then
    select * into a from public.social_knowledge_answers x where x.id = p_answer and x.entry_id = p_entry;
    if a.id is null then raise exception 'social:not_found'; end if;
  end if;
  update public.social_knowledge set accepted_answer_id = p_answer where id = p_entry;
  if a.id is not null and a.author_id <> auth.uid() then
    perform social_int.award(a.author_id, 'respuesta_aceptada', null, 'Primera respuesta aceptada');
  end if;
end $$;

-- Search by words and by concept: "liquidez" also finds entries tagged with Liquidez, BSL or SSL.
create function public.social_knowledge_search(
  p_q text default null,
  p_kind text default null,
  p_concept uuid default null,
  p_topic text default null,
  p_sort text default 'recent',
  p_saved boolean default false,
  p_offset integer default 0,
  p_lim integer default 20
) returns setof public.social_knowledge
language sql stable set search_path = '' as $$
  with q as (
    select nullif(btrim(coalesce(p_q, '')), '') as t
  ), tq as (
    select t, case when t is null then null else websearch_to_tsquery('spanish', t) end as v,
      replace(replace(replace(coalesce(t, ''), '\', '\\'), '%', '\%'), '_', '\_') as pat
    from q
  ), matched as (
    select c.id from public.social_concepts c, tq
    where tq.t is not null and char_length(tq.t) >= 2 and (
      c.name ilike '%' || tq.pat || '%' or c.slug = lower(tq.t)
      or exists (select 1 from unnest(c.aliases) a where a ilike '%' || tq.pat || '%')
    )
    union
    -- the parts of a matched concept (Liquidez also brings BSL and SSL)
    select l.from_id from public.social_concept_links l, public.social_concepts c, tq
    where l.relation = 'part_of' and l.to_id = c.id and tq.t is not null and char_length(tq.t) >= 2
      and (c.name ilike '%' || tq.pat || '%' or exists (select 1 from unnest(c.aliases) a where a ilike '%' || tq.pat || '%'))
  ), scored as (
    select k.*,
      case when tq.t is null then 0 else
        ts_rank(k.search, tq.v)
        + case when exists (select 1 from public.social_knowledge_concepts kc where kc.entry_id = k.id and kc.concept_id in (select id from matched)) then 1 else 0 end
      end as score
    from public.social_knowledge k, tq
    where (tq.t is null or k.search @@ tq.v
           or exists (select 1 from public.social_knowledge_concepts kc where kc.entry_id = k.id and kc.concept_id in (select id from matched)))
      and (p_kind is null or k.kind = p_kind)
      and (p_concept is null or exists (select 1 from public.social_knowledge_concepts kc where kc.entry_id = k.id and kc.concept_id = p_concept))
      and (p_topic is null or p_topic = any (k.topics))
      and (not p_saved or exists (select 1 from public.social_knowledge_saves s where s.entry_id = k.id and s.user_id = auth.uid()))
      and not k.hidden
  )
  select id, author_id, kind, title, body, url, topics, helpful_count, votes_count, answers_count, accepted_answer_id,
         flags, hidden, search, created_at, updated_at
  from scored
  order by
    case when p_sort = 'helpful' then helpful_count end desc nulls last,
    score desc,
    created_at desc
  offset greatest(coalesce(p_offset, 0), 0)
  limit least(greatest(coalesce(p_lim, 20), 1), 50)
$$;

-- Related entries: shared concepts weigh most, then neighbouring concepts in the graph, then shared topics.
create function public.social_knowledge_related(p_entry uuid, p_lim integer default 6)
returns setof public.social_knowledge
language sql stable set search_path = '' as $$
  with me as (
    select k.id, k.topics from public.social_knowledge k where k.id = p_entry
  ), mc as (
    select kc.concept_id from public.social_knowledge_concepts kc where kc.entry_id = p_entry
  ), nc as (
    select case when l.from_id in (select concept_id from mc) then l.to_id else l.from_id end as concept_id
    from public.social_concept_links l
    where l.from_id in (select concept_id from mc) or l.to_id in (select concept_id from mc)
  ), candidates as (
    select kc.entry_id as id from public.social_knowledge_concepts kc
    where kc.concept_id in (select concept_id from mc union select concept_id from nc)
    union
    select k.id from public.social_knowledge k, me where k.topics && me.topics
  ), scored as (
    select k.*,
      3 * (select count(*) from public.social_knowledge_concepts kc where kc.entry_id = k.id and kc.concept_id in (select concept_id from mc))
      + (select count(*) from public.social_knowledge_concepts kc where kc.entry_id = k.id
           and kc.concept_id in (select concept_id from nc) and kc.concept_id not in (select concept_id from mc))
      + 2 * coalesce(cardinality(array(select unnest(k.topics) intersect select unnest(me.topics))), 0) as score
    from public.social_knowledge k, me
    where k.id in (select id from candidates) and k.id <> me.id and not k.hidden
  )
  select id, author_id, kind, title, body, url, topics, helpful_count, votes_count, answers_count, accepted_answer_id,
         flags, hidden, search, created_at, updated_at
  from scored
  where score > 0
  order by score desc, helpful_count desc, created_at desc
  limit least(greatest(coalesce(p_lim, 6), 1), 20)
$$;

-- collections can hold knowledge entries the owner can see
drop policy social_collection_items_insert on public.social_collection_items;
create policy social_collection_items_insert on public.social_collection_items for insert to authenticated
  with check (
    social_int.owns_collection(collection_id, (select auth.uid()))
    and (item_type <> 'post' or social_int.can_see_post(item_id, (select auth.uid())))
    and (item_type <> 'knowledge' or social_int.can_see_knowledge(item_id, (select auth.uid())))
  );

-- ---------------------------------------------------------------- challenges
create table public.social_challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 5 and 80),
  description text not null default '' check (char_length(description) <= 1000),
  kind text not null check (kind in ('journal', 'study', 'backtesting', 'discipline')),
  days integer not null check (days in (7, 14, 21, 30)),
  daily_prompt text not null check (char_length(btrim(daily_prompt)) between 10 and 300),
  official boolean not null default false,
  created_by uuid references public.social_profiles on delete set null,
  participants_count integer not null default 0,
  completions_count integer not null default 0,
  flags text[] not null default '{}',
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index social_challenges_popular_idx on public.social_challenges (official desc, participants_count desc, created_at desc);
create index social_challenges_creator_idx on public.social_challenges (created_by, created_at desc);
alter table public.social_challenges enable row level security;
revoke all on public.social_challenges from anon, authenticated;
grant select, delete on public.social_challenges to authenticated;
grant insert (title, description, kind, days, daily_prompt) on public.social_challenges to authenticated;

create policy social_challenges_select on public.social_challenges for select to authenticated
  using (
    social_int.is_member((select auth.uid()))
    and (not hidden or created_by = (select auth.uid()) or social_int.is_staff((select auth.uid())))
    and (created_by is null or not social_int.blocked(created_by, (select auth.uid())))
  );
create policy social_challenges_insert on public.social_challenges for insert to authenticated
  with check (social_int.can_act((select auth.uid())));

create function social_int.challenges_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t text;
begin
  -- seeds and staff work from SQL without a user session; the API always has one
  if auth.uid() is null then return new; end if;
  new.created_by := auth.uid();
  new.official := false;
  new.participants_count := 0;
  new.completions_count := 0;
  new.hidden := false;
  new.created_at := now();
  if (select p.created_at > now() - interval '24 hours' from public.social_profiles p where p.id = new.created_by) then
    raise exception 'social:new_account';
  end if;
  if (select count(*) from public.social_challenges c where c.created_by = new.created_by and c.created_at > now() - interval '1 day') >= 3 then
    raise exception 'social:rate_limited';
  end if;
  t := new.title || ' ' || new.description || ' ' || new.daily_prompt;
  -- challenges reward constancy and learning, never money or trading results
  if t ~* '\m(ganar|ganancias?|profits?|pnl|rentabilidad|payouts?|fondead[ao]s?|funded|retiros?)\M|[$€]\s?\d|\d\s?[$€]|\d\s?(usd|eur|d[oó]lares|euros)\M' then
    raise exception 'social:challenge_money';
  end if;
  new.title := btrim(new.title);
  new.flags := social_int.content_flags(t);
  return new;
end $$;
create trigger social_challenges_guard before insert on public.social_challenges
  for each row execute function social_int.challenges_guard();

create table public.social_challenge_participants (
  challenge_id uuid not null references public.social_challenges on delete cascade,
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  tz text not null default 'UTC',
  joined_at timestamptz not null default now(),
  checkins integer not null default 0,
  points integer not null default 0,
  streak integer not null default 0,
  best_streak integer not null default 0,
  last_day integer not null default 0,
  completed_at timestamptz,
  primary key (challenge_id, user_id)
);
create index social_challenge_participants_user_idx on public.social_challenge_participants (user_id, joined_at desc);
alter table public.social_challenge_participants enable row level security;
revoke all on public.social_challenge_participants from anon, authenticated;
grant select, delete on public.social_challenge_participants to authenticated;
grant insert (challenge_id, tz) on public.social_challenge_participants to authenticated;
create policy social_cparticipants_select on public.social_challenge_participants for select to authenticated
  using (user_id = (select auth.uid()));
create policy social_cparticipants_insert on public.social_challenge_participants for insert to authenticated
  with check (
    user_id = (select auth.uid()) and social_int.can_act((select auth.uid()))
    and exists (select 1 from public.social_challenges c where c.id = challenge_id and not c.hidden)
  );
create policy social_cparticipants_delete on public.social_challenge_participants for delete to authenticated
  using (user_id = (select auth.uid()));

create function social_int.cparticipants_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.user_id := auth.uid();
  new.joined_at := now();
  new.checkins := 0;
  new.points := 0;
  new.streak := 0;
  new.best_streak := 0;
  new.last_day := 0;
  new.completed_at := null;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.tz) then new.tz := 'UTC'; end if;
  -- at most 5 challenges running at once
  if (
    select count(*) from public.social_challenge_participants p
    join public.social_challenges c on c.id = p.challenge_id
    where p.user_id = new.user_id and p.completed_at is null and p.joined_at > now() - make_interval(days => c.days)
  ) >= 5 then
    raise exception 'social:limit';
  end if;
  return new;
end $$;
create trigger social_challenge_participants_guard before insert on public.social_challenge_participants
  for each row execute function social_int.cparticipants_guard();

create function social_int.cparticipants_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  creator uuid;
begin
  if tg_op = 'INSERT' then
    update public.social_challenges set participants_count = participants_count + 1 where id = new.challenge_id
    returning created_by into creator;
    perform social_int.notify(creator, new.user_id, 'challenge', jsonb_build_object('challenge_id', new.challenge_id));
  else
    update public.social_challenges set participants_count = greatest(participants_count - 1, 0) where id = old.challenge_id;
  end if;
  return null;
end $$;
create trigger social_challenge_participants_after after insert or delete on public.social_challenge_participants
  for each row execute function social_int.cparticipants_after();

-- the creator can delete a challenge while nobody else has joined it
create function social_int.challenge_has_others(ch uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_challenge_participants p where p.challenge_id = ch and p.user_id <> uid)
$$;
create policy social_challenges_delete on public.social_challenges for delete to authenticated
  using (
    (created_by = (select auth.uid()) and not official and not social_int.challenge_has_others(id, (select auth.uid())))
    or social_int.is_staff((select auth.uid()))
  );

-- one check-in per day of the challenge, with an optional private note of what was learnt
create table public.social_challenge_checkins (
  challenge_id uuid not null,
  user_id uuid not null,
  day integer not null check (day between 1 and 30),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  primary key (challenge_id, user_id, day),
  foreign key (challenge_id, user_id) references public.social_challenge_participants on delete cascade
);
create index social_challenge_checkins_recent_idx on public.social_challenge_checkins (created_at desc);
alter table public.social_challenge_checkins enable row level security;
revoke all on public.social_challenge_checkins from anon, authenticated;
grant select on public.social_challenge_checkins to authenticated;
create policy social_ccheckins_select on public.social_challenge_checkins for select to authenticated
  using (user_id = (select auth.uid()));

-- Day number of the challenge for a participant, in their own time zone (day 1 is the day they joined).
create function social_int.challenge_day(p public.social_challenge_participants) returns integer
language sql stable set search_path = '' as $$
  select ((now() at time zone p.tz)::date - (p.joined_at at time zone p.tz)::date) + 1
$$;

-- Check in for today. 10 points, 5 more with a note of at least 40 characters, 50 on completion.
-- A challenge is completed with check-ins on at least 80 % of its days.
create function public.social_challenge_checkin(p_challenge uuid, p_note text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ch public.social_challenges;
  pa public.social_challenge_participants;
  d integer;
  pts integer;
  note text := btrim(coalesce(p_note, ''));
  finished boolean := false;
begin
  if not social_int.can_act(auth.uid()) then raise exception 'social:forbidden'; end if;
  select * into ch from public.social_challenges c where c.id = p_challenge;
  select * into pa from public.social_challenge_participants p
  where p.challenge_id = p_challenge and p.user_id = auth.uid() for update;
  if ch.id is null or pa.user_id is null then raise exception 'social:not_found'; end if;
  d := social_int.challenge_day(pa);
  if d > ch.days then raise exception 'social:challenge_over'; end if;
  if exists (
    select 1 from public.social_challenge_checkins k
    where k.challenge_id = p_challenge and k.user_id = pa.user_id and k.day = d
  ) then
    raise exception 'social:already_checked_in';
  end if;
  insert into public.social_challenge_checkins (challenge_id, user_id, day, note) values (p_challenge, pa.user_id, d, note);
  pts := 10 + case when char_length(note) >= 40 then 5 else 0 end;
  update public.social_challenge_participants p set
    checkins = p.checkins + 1,
    points = p.points + pts,
    streak = case when p.last_day = d - 1 then p.streak + 1 else 1 end,
    best_streak = greatest(p.best_streak, case when p.last_day = d - 1 then p.streak + 1 else 1 end),
    last_day = d
  where p.challenge_id = p_challenge and p.user_id = pa.user_id
  returning * into pa;
  if pa.completed_at is null and pa.checkins >= ceil(ch.days * 0.8) then
    update public.social_challenge_participants p set completed_at = now(), points = p.points + 50
    where p.challenge_id = p_challenge and p.user_id = pa.user_id;
    update public.social_challenges set completions_count = completions_count + 1 where id = p_challenge;
    perform social_int.award(pa.user_id, 'reto_completado', p_challenge, ch.title);
    finished := true;
    pts := pts + 50;
  end if;
  if pa.streak >= 7 then
    perform social_int.award(pa.user_id, 'constancia_7', null, 'Racha de 7 días seguidos');
  end if;
  return jsonb_build_object('day', d, 'points', pts, 'streak', pa.streak, 'completed', finished);
end $$;

-- Participation leaderboard: of one challenge, or of the last 30 days across all of them.
-- Only people the viewer can see; minors appear only to themselves.
create function public.social_challenge_leaderboard(p_challenge uuid default null, p_lim integer default 20)
returns table (
  user_id uuid, username text, display_name text, avatar_path text,
  points bigint, checkins bigint, completed boolean, is_me boolean
)
language sql stable security definer set search_path = '' as $$
  with base as (
    select p.user_id, p.points::bigint as pts, p.checkins::bigint as n, p.completed_at is not null as done
    from public.social_challenge_participants p
    where p_challenge is not null and p.challenge_id = p_challenge
    union all
    select k.user_id,
      sum(10 + case when char_length(k.note) >= 40 then 5 else 0 end)
        + 50 * (select count(*) from public.social_challenge_participants q
                where q.user_id = k.user_id and q.completed_at > now() - interval '30 days'),
      count(*), false
    from public.social_challenge_checkins k
    where p_challenge is null and k.created_at > now() - interval '30 days'
    group by k.user_id
  )
  select b.user_id, pr.username, pr.display_name, pr.avatar_path, b.pts, b.n, b.done, b.user_id = auth.uid()
  from base b
  join public.social_profiles pr on pr.id = b.user_id
  where social_int.is_member(auth.uid()) and b.n > 0
    and (b.user_id = auth.uid() or (social_int.can_see(b.user_id, auth.uid()) and not social_int.is_minor(b.user_id)))
  order by b.pts desc, b.n desc, pr.username
  limit least(greatest(coalesce(p_lim, 20), 1), 50)
$$;

insert into public.social_challenges (title, description, kind, days, daily_prompt, official) values
  ('Diario de trading: 7 días',
   'Una semana anotando cada sesión. El objetivo es crear el hábito de revisar lo que haces, no el resultado de las operaciones.',
   'journal', 7,
   'Anota hoy una operación o una sesión de análisis: qué viste, qué hiciste y qué aprendiste. Si no operaste, explica por qué.', true),
  ('Un concepto al día',
   'Durante dos semanas estudia un concepto del mapa de Knowledge cada día y explícalo con tus palabras.',
   'study', 14,
   'Elige un concepto de Knowledge, estúdialo y escribe en dos o tres frases qué has entendido.', true),
  ('Plan antes de la sesión',
   'Dos semanas preparando el día antes de abrir el gráfico, para operar con reglas y no por impulso.',
   'discipline', 14,
   'Antes de operar escribe tu plan del día: niveles clave, sesgo, riesgo máximo y en qué casos no vas a operar.', true),
  ('Backtesting de 21 días',
   'Tres semanas revisando tu setup sobre datos históricos para conocerlo mejor.',
   'backtesting', 21,
   'Haz una sesión de backtesting de tu setup y apunta cuántos ejemplos revisaste y qué patrón te llamó la atención.', true),
  ('Sin revenge trading: 7 días',
   'Una semana cerrando cada día sin operaciones impulsivas después de una pérdida.',
   'discipline', 7,
   'Cierra el día sin operar por impulso tras una pérdida y anota cómo gestionaste la frustración.', true);

-- ---------------------------------------------------------------- moderation
create or replace function social_int.on_report_threshold(kind text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kind = 'post' then update public.social_posts set hidden = true where id = target;
  elsif kind = 'comment' then update public.social_comments set hidden = true where id = target;
  elsif kind = 'story' then update public.social_stories set hidden = true where id = target;
  elsif kind = 'message' then update public.social_messages set hidden = true where id = target;
  elsif kind = 'channel_message' then update public.social_channel_messages set hidden = true where id = target;
  elsif kind = 'knowledge' then update public.social_knowledge set hidden = true where id = target;
  elsif kind = 'answer' then update public.social_knowledge_answers set hidden = true where id = target;
  elsif kind = 'challenge' then update public.social_challenges set hidden = true where id = target;
  end if;
end $$;

-- internal helpers only run inside other definer functions (the visibility helpers stay callable: policies use them)
revoke all on function social_int.award(uuid, text, uuid, text) from public, anon, authenticated;
revoke all on function social_int.challenge_day(public.social_challenge_participants) from public, anon, authenticated;
revoke all on function public.social_accept_answer(uuid, uuid) from public, anon;
revoke all on function public.social_challenge_checkin(uuid, text) from public, anon;
revoke all on function public.social_challenge_leaderboard(uuid, integer) from public, anon;
revoke all on function public.social_knowledge_search(text, text, uuid, text, text, boolean, integer, integer) from public, anon;
revoke all on function public.social_knowledge_related(uuid, integer) from public, anon;
grant execute on function public.social_accept_answer(uuid, uuid) to authenticated;
grant execute on function public.social_challenge_checkin(uuid, text) to authenticated;
grant execute on function public.social_challenge_leaderboard(uuid, integer) to authenticated;
grant execute on function public.social_knowledge_search(text, text, uuid, text, text, boolean, integer, integer) to authenticated;
grant execute on function public.social_knowledge_related(uuid, integer) to authenticated;
