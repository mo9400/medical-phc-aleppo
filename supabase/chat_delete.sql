-- حذف المحادثات الخاصة (ليس المجموعة العامة)
-- نفّذ في Supabase SQL Editor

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

grant execute on function public.delete_direct_chat(uuid) to authenticated;
