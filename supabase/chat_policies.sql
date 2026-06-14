-- سياسات RLS للدردشة — نفّذ بعد chat.sql

alter table public.chat_conversations enable row level security;
alter table public.chat_participants enable row level security;
alter table public.chat_messages enable row level security;

-- السماح للمستخدمين برؤية زملائهم ضمن نفس المركز (لاختيار جهة المراسلة)
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select"
on public.profiles
for select
using (
  id = auth.uid()
  or public.current_role() = 'super_admin'
  or (
    public.current_role() = 'center_manager'
    and (
      center_id = public.current_center_id()
      or role = 'super_admin'
      or role = 'center_manager'
    )
  )
  or (
    public.current_role() = 'center_user'
    and center_id is not null
    and center_id = public.current_center_id()
  )
);

drop policy if exists "chat_conversations_select" on public.chat_conversations;
create policy "chat_conversations_select"
on public.chat_conversations
for select
using (public.is_chat_participant(id, auth.uid()));

drop policy if exists "chat_participants_select" on public.chat_participants;
create policy "chat_participants_select"
on public.chat_participants
for select
using (public.is_chat_participant(conversation_id, auth.uid()));

drop policy if exists "chat_participants_update_self" on public.chat_participants;
create policy "chat_participants_update_self"
on public.chat_participants
for update
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists "chat_messages_select" on public.chat_messages;
create policy "chat_messages_select"
on public.chat_messages
for select
using (public.is_chat_participant(conversation_id, auth.uid()));

drop policy if exists "chat_messages_insert" on public.chat_messages;
create policy "chat_messages_insert"
on public.chat_messages
for insert
with check (
  sender_id = auth.uid()
  and public.is_chat_participant(conversation_id, auth.uid())
);

grant execute on function public.get_or_create_direct_chat(uuid) to authenticated;
grant execute on function public.get_my_chat_conversations() to authenticated;
grant execute on function public.get_chat_contacts() to authenticated;
grant execute on function public.ensure_general_chat_membership() to authenticated;
grant execute on function public.get_conversation_messages(uuid) to authenticated;
grant execute on function public.get_chat_sender_name(uuid) to authenticated;
grant execute on function public.delete_direct_chat(uuid) to authenticated;
