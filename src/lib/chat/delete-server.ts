import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { GENERAL_CHAT_ID } from "@/lib/chat/constants";

export async function deleteDirectChatForCurrentUser(
  conversationId: string,
): Promise<{ ok: boolean; error: string | null }> {
  await requireAuth();

  if (conversationId === GENERAL_CHAT_ID) {
    return { ok: false, error: "لا يمكن حذف المجموعة العامة." };
  }

  const supabase = await createClient();
  const { data: conversation, error: conversationError } = await supabase
    .from("chat_conversations")
    .select("id, is_global, conversation_type")
    .eq("id", conversationId)
    .maybeSingle();

  if (conversationError || !conversation) {
    return { ok: false, error: conversationError?.message ?? "المحادثة غير موجودة." };
  }

  if (conversation.is_global || conversation.conversation_type !== "direct") {
    return { ok: false, error: "لا يمكن حذف هذه المحادثة." };
  }

  const profile = await requireAuth();
  const { data: participant, error: participantError } = await supabase
    .from("chat_participants")
    .select("user_id")
    .eq("conversation_id", conversationId)
    .eq("user_id", profile.id)
    .maybeSingle();

  if (participantError || !participant) {
    return { ok: false, error: "غير مصرح بحذف هذه المحادثة." };
  }

  const admin = createAdminClient();
  const { error: deleteError } = await admin
    .from("chat_conversations")
    .delete()
    .eq("id", conversationId);

  if (deleteError) {
    return { ok: false, error: deleteError.message };
  }

  return { ok: true, error: null };
}
