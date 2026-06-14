import { createClient } from "@/lib/supabase/server";
import { mergeGeneralConversation, type ChatBootstrapResult } from "@/lib/chat/bootstrap";
import { ensureGeneralChatMembershipForCurrentUser } from "@/lib/chat/ensure-server";
import { GENERAL_CHAT_ID } from "@/lib/chat/constants";
import type {
  ChatContact,
  ChatConversationSummary,
  ChatMessage,
} from "@/lib/chat/types";

export async function bootstrapChatData(): Promise<ChatBootstrapResult> {
  const ensure = await ensureGeneralChatMembershipForCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_chat_conversations");

  if (error) {
    return {
      conversations: mergeGeneralConversation([]),
      setupError: ensure.error ?? error.message,
      generalChatReady: ensure.ok,
    };
  }

  const conversations = mergeGeneralConversation((data ?? []) as ChatConversationSummary[]);

  return {
    conversations,
    setupError: ensure.ok ? null : ensure.error,
    generalChatReady: ensure.ok || conversations.some((item) => item.conversation_id === GENERAL_CHAT_ID),
  };
}

export async function getChatContacts(): Promise<ChatContact[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_chat_contacts");

  if (error) {
    console.error("get_chat_contacts failed:", error.message);
    return [];
  }

  return (data ?? []) as ChatContact[];
}

export async function getChatConversations(): Promise<ChatConversationSummary[]> {
  const bootstrap = await bootstrapChatData();
  return bootstrap.conversations;
}

export async function getConversationMessages(
  conversationId: string,
): Promise<ChatMessage[]> {
  const supabase = await createClient();

  if (conversationId === GENERAL_CHAT_ID) {
    await ensureGeneralChatMembershipForCurrentUser();
  }

  const { data, error } = await supabase.rpc("get_conversation_messages", {
    conv_id: conversationId,
  });

  if (error) {
    console.error("get_conversation_messages failed:", error.message);
    return [];
  }

  return (data ?? []) as ChatMessage[];
}

export async function getTotalUnreadCount(): Promise<number> {
  const conversations = await getChatConversations();
  return conversations.reduce((sum, item) => sum + Number(item.unread_count ?? 0), 0);
}
