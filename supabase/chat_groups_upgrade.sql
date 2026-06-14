-- ترقية الدردشة: مديرو المراكز + المجموعة العامة
-- نفّذ بعد chat.sql و chat_policies.sql إذا كانت الدردشة مفعّلة مسبقاً

do $$
begin
  if not exists (select 1 from pg_type where typname = 'chat_conversation_type') then
    create type public.chat_conversation_type as enum ('direct', 'group');
  end if;
end$$;

alter table public.chat_conversations
  add column if not exists conversation_type public.chat_conversation_type not null default 'direct';

alter table public.chat_conversations
  add column if not exists title text;

alter table public.chat_conversations
  add column if not exists is_global boolean not null default false;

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

-- إعادة إنشاء الدوال التي تغيّر نوع الإرجاع (يتطلب DROP أولاً)
drop function if exists public.get_my_chat_conversations();
drop function if exists public.get_conversation_messages(uuid);
drop function if exists public.get_chat_sender_name(uuid);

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

grant execute on function public.ensure_general_chat_membership() to authenticated;
grant execute on function public.get_my_chat_conversations() to authenticated;
grant execute on function public.get_or_create_direct_chat(uuid) to authenticated;
grant execute on function public.get_conversation_messages(uuid) to authenticated;
grant execute on function public.get_chat_sender_name(uuid) to authenticated;
