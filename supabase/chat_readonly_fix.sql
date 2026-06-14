-- إصلاح: cannot execute INSERT in a read-only transaction
-- السبب: get_my_chat_conversations كانت STABLE وتستدعي INSERT داخلها
-- نفّذ هذا الملف في Supabase SQL Editor

drop function if exists public.get_my_chat_conversations();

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

grant execute on function public.ensure_general_chat_membership() to authenticated;
grant execute on function public.get_my_chat_conversations() to authenticated;
