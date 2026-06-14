import { requireAuth } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { GENERAL_CHAT_ID, GENERAL_CHAT_TITLE } from "@/lib/chat/constants";

export async function ensureGeneralChatMembershipForUser(
  userId: string,
): Promise<{ ok: boolean; error: string | null }> {
  try {
    const admin = createAdminClient();
    const now = new Date().toISOString();

    const { error: conversationError } = await admin.from("chat_conversations").upsert(
      {
        id: GENERAL_CHAT_ID,
        conversation_type: "group",
        title: GENERAL_CHAT_TITLE,
        is_global: true,
        updated_at: now,
      },
      { onConflict: "id" },
    );

    if (conversationError) {
      return { ok: false, error: conversationError.message };
    }

    const { error: participantError } = await admin.from("chat_participants").upsert(
      {
        conversation_id: GENERAL_CHAT_ID,
        user_id: userId,
        last_read_at: now,
        joined_at: now,
      },
      { onConflict: "conversation_id,user_id" },
    );

    if (participantError) {
      return { ok: false, error: participantError.message };
    }

    return { ok: true, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر تجهيز المجموعة العامة.";
    return { ok: false, error: message };
  }
}

export async function ensureGeneralChatMembershipForCurrentUser() {
  const profile = await requireAuth();
  return ensureGeneralChatMembershipForUser(profile.id);
}
