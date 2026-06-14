import { GENERAL_CHAT_ID, GENERAL_CHAT_TITLE } from "@/lib/chat/constants";
import type { ChatConversationSummary } from "@/lib/chat/types";

export function normalizeConversation(
  conversation: ChatConversationSummary,
): ChatConversationSummary {
  const isGlobal =
    conversation.is_global ||
    conversation.conversation_id === GENERAL_CHAT_ID ||
    conversation.title === GENERAL_CHAT_TITLE;

  return {
    ...conversation,
    conversation_type:
      conversation.conversation_type ??
      (isGlobal ? "group" : "direct"),
    title: isGlobal ? GENERAL_CHAT_TITLE : conversation.title,
    is_global: isGlobal,
    other_user_name: isGlobal
      ? GENERAL_CHAT_TITLE
      : conversation.other_user_name,
  };
}

export function createGeneralConversationFallback(): ChatConversationSummary {
  return {
    conversation_id: GENERAL_CHAT_ID,
    conversation_type: "group",
    title: GENERAL_CHAT_TITLE,
    is_global: true,
    other_user_id: null,
    other_user_name: GENERAL_CHAT_TITLE,
    other_user_role: null,
    last_message_body: null,
    last_message_at: null,
    unread_count: 0,
  };
}

export function mergeGeneralConversation(
  conversations: ChatConversationSummary[],
): ChatConversationSummary[] {
  const normalized = conversations.map(normalizeConversation);
  const hasGeneral = normalized.some(
    (item) => item.is_global || item.conversation_id === GENERAL_CHAT_ID,
  );

  const list = hasGeneral
    ? normalized
    : [createGeneralConversationFallback(), ...normalized];

  return [...list].sort((a, b) => {
    if (a.is_global && !b.is_global) return -1;
    if (!a.is_global && b.is_global) return 1;

    const aTime = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
    const bTime = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
    return bTime - aTime;
  });
}

export type ChatBootstrapResult = {
  conversations: ChatConversationSummary[];
  setupError: string | null;
  generalChatReady: boolean;
};
