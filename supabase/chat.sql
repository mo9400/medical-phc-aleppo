-- دردشة المستخدمين — نفّذ بعد schema.sql و policies.sql

do $$
begin
  if not exists (select 1 from pg_type where typname = 'chat_conversation_type') then
    create type public.chat_conversation_type as enum ('direct', 'group');
  end if;
end$$;

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  conversation_type public.chat_conversation_type not null default 'direct',
  title text,
  is_global boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_participants (
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists chat_participants_user_id_idx
  on public.chat_participants (user_id);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_conversation_created_idx
  on public.chat_messages (conversation_id, created_at desc);

create or replace function public.users_can_chat(user_a uuid, user_b uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  role_a public.app_role;
  role_b public.app_role;
  center_a uuid;
  center_b uuid;
begin
  if user_a is null or user_b is null or user_a = user_b then
    return false;
  end if;

  select p.role, p.center_id into role_a, center_a from public.profiles p where p.id = user_a;
  select p.role, p.center_id into role_b, center_b from public.profiles p where p.id = user_b;

  if role_a is null or role_b is null then
    return false;
  end if;

  if (
    role_a = 'super_admin' and role_b = 'center_manager'
  ) or (
    role_b = 'super_admin' and role_a = 'center_manager'
  ) then
    return true;
  end if;

  if role_a = 'center_manager' and role_b = 'center_manager' then
    return true;
  end if;

  if center_a is not null and center_a = center_b then
    return true;
  end if;

  return false;
end;
$$;

create or replace function public.is_chat_participant(conversation uuid, user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_participants cp
    where cp.conversation_id = conversation
      and cp.user_id = user_id
  );
$$;

create or replace function public.touch_chat_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.chat_conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists chat_messages_touch_conversation on public.chat_messages;
create trigger chat_messages_touch_conversation
after insert on public.chat_messages
for each row
execute function public.touch_chat_conversation();

create or replace function public.get_or_create_direct_chat(other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  conv_id uuid;
begin
  if me is null then
    raise exception 'not authenticated';
  end if;

  if not public.users_can_chat(me, other_user_id) then
    raise exception 'not allowed to chat with this user';
  end if;

  select cp1.conversation_id
  into conv_id
  from public.chat_participants cp1
  join public.chat_participants cp2
    on cp1.conversation_id = cp2.conversation_id
  join public.chat_conversations c
    on c.id = cp1.conversation_id
  where cp1.user_id = me
    and cp2.user_id = other_user_id
    and c.conversation_type = 'direct'
  group by cp1.conversation_id
  having count(*) = 2
  limit 1;

  if conv_id is not null then
    return conv_id;
  end if;

  insert into public.chat_conversations (conversation_type)
  values ('direct')
  returning id into conv_id;

  insert into public.chat_participants (conversation_id, user_id)
  values
    (conv_id, me),
    (conv_id, other_user_id);

  return conv_id;
end;
$$;

drop function if exists public.get_my_chat_conversations();
drop function if exists public.get_conversation_messages(uuid);
drop function if exists public.get_chat_sender_name(uuid);

create or replace function public.ensure_general_chat_membership()
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  general_id uuid := '11111111-1111-4111-8111-111111111111';
begin
  if me is null then
    raise exception 'not authenticated';
  end if;

  insert into public.chat_conversations (id, conversation_type, title, is_global)
  values (general_id, 'group', 'المجموعة العامة', true)
  on conflict (id) do update
  set
    conversation_type = excluded.conversation_type,
    title = excluded.title,
    is_global = excluded.is_global,
    updated_at = now();

  update public.chat_conversations
  set
    conversation_type = 'group',
    title = 'المجموعة العامة',
    is_global = true,
    updated_at = now()
  where id = general_id;

  insert into public.chat_participants (conversation_id, user_id)
  values (general_id, me)
  on conflict do nothing;

  return general_id;
end;
$$;

create or replace function public.get_my_chat_conversations()
returns table (
  conversation_id uuid,
  conversation_type public.chat_conversation_type,
  title text,
  is_global boolean,
  other_user_id uuid,
  other_user_name text,
  other_user_role public.app_role,
  last_message_body text,
  last_message_at timestamptz,
  unread_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return query
  with my_conversations as (
    select cp.conversation_id, cp.last_read_at
    from public.chat_participants cp
    where cp.user_id = auth.uid()
  ),
  conversation_meta as (
    select
      mc.conversation_id,
      mc.last_read_at,
      c.conversation_type,
      c.title,
      c.is_global
    from my_conversations mc
    join public.chat_conversations c on c.id = mc.conversation_id
  ),
  direct_other as (
    select
      cm.conversation_id,
      cp.user_id as other_user_id
    from conversation_meta cm
    join public.chat_participants cp
      on cp.conversation_id = cm.conversation_id
     and cp.user_id <> auth.uid()
    where cm.conversation_type = 'direct'
  ),
  last_messages as (
    select distinct on (m.conversation_id)
      m.conversation_id,
      m.body,
      m.created_at
    from public.chat_messages m
    join my_conversations mc on mc.conversation_id = m.conversation_id
    order by m.conversation_id, m.created_at desc
  ),
  unread as (
    select
      m.conversation_id,
      count(*)::bigint as unread_count
    from public.chat_messages m
    join conversation_meta cm on cm.conversation_id = m.conversation_id
    where m.sender_id <> auth.uid()
      and m.created_at > cm.last_read_at
    group by m.conversation_id
  )
  select
    cm.conversation_id,
    cm.conversation_type,
    cm.title,
    cm.is_global,
    d.other_user_id,
    case
      when cm.conversation_type = 'group' then cm.title
      else p.full_name
    end as other_user_name,
    case
      when cm.conversation_type = 'group' then null
      else p.role
    end as other_user_role,
    lm.body as last_message_body,
    lm.created_at as last_message_at,
    coalesce(u.unread_count, 0) as unread_count
  from conversation_meta cm
  left join direct_other d on d.conversation_id = cm.conversation_id
  left join public.profiles p on p.id = d.other_user_id
  left join last_messages lm on lm.conversation_id = cm.conversation_id
  left join unread u on u.conversation_id = cm.conversation_id
  order by
    cm.is_global desc,
    coalesce(lm.created_at, cm.last_read_at) desc;
end;
$$;

create or replace function public.get_chat_contacts()
returns table (
  id uuid,
  full_name text,
  role public.app_role,
  center_id uuid
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.full_name, p.role, p.center_id
  from public.profiles p
  where p.id <> auth.uid()
    and public.users_can_chat(auth.uid(), p.id)
  order by p.full_name;
$$;

create or replace function public.get_conversation_messages(conv_id uuid)
returns table (
  id uuid,
  conversation_id uuid,
  sender_id uuid,
  sender_name text,
  body text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    m.id,
    m.conversation_id,
    m.sender_id,
    p.full_name as sender_name,
    m.body,
    m.created_at
  from public.chat_messages m
  join public.profiles p on p.id = m.sender_id
  where m.conversation_id = conv_id
    and public.is_chat_participant(conv_id, auth.uid())
  order by m.created_at asc
  limit 200;
$$;

create or replace function public.get_chat_sender_name(target_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.full_name
  from public.profiles p
  where p.id = target_user_id
    and (
      target_user_id = auth.uid()
      or public.users_can_chat(auth.uid(), target_user_id)
      or exists (
        select 1
        from public.chat_participants cp1
        join public.chat_participants cp2
          on cp1.conversation_id = cp2.conversation_id
        where cp1.user_id = auth.uid()
          and cp2.user_id = target_user_id
      )
    )
  limit 1;
$$;

create or replace function public.delete_direct_chat(conversation_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not authenticated';
  end if;

  if conversation_id = '11111111-1111-4111-8111-111111111111'::uuid then
    raise exception 'cannot delete general group chat';
  end if;

  if not exists (
    select 1
    from public.chat_conversations c
    join public.chat_participants cp on cp.conversation_id = c.id
    where c.id = conversation_id
      and cp.user_id = me
      and c.is_global = false
      and c.conversation_type = 'direct'
  ) then
    raise exception 'not allowed to delete this conversation';
  end if;

  delete from public.chat_conversations c
  where c.id = conversation_id;

  return true;
end;
$$;

insert into public.chat_conversations (id, conversation_type, title, is_global)
values (
  '11111111-1111-4111-8111-111111111111',
  'group',
  'المجموعة العامة',
  true
)
on conflict (id) do update
set
  conversation_type = excluded.conversation_type,
  title = excluded.title,
  is_global = excluded.is_global;

alter table public.chat_messages replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.chat_messages;
    exception
      when duplicate_object then null;
    end;
  end if;
end $$;
