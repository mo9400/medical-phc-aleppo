-- إصلاح المجموعة العامة إذا لم تظهر
-- نفّذ هذا الملف في Supabase SQL Editor

update public.chat_conversations
set
  conversation_type = 'group',
  title = 'المجموعة العامة',
  is_global = true,
  updated_at = now()
where id = '11111111-1111-4111-8111-111111111111';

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
  is_global = excluded.is_global,
  updated_at = now();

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

grant execute on function public.ensure_general_chat_membership() to authenticated;

-- إضافة جميع المستخدمين الحاليين للمجموعة العامة
insert into public.chat_participants (conversation_id, user_id)
select '11111111-1111-4111-8111-111111111111', p.id
from public.profiles p
on conflict do nothing;
