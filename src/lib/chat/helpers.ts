import { ROLE_LABELS_AR } from "@/lib/constants";
import type { AppRole } from "@/lib/supabase/types";
import type { ChatConversationSummary } from "@/lib/chat/types";

export function formatChatTimestamp(value: string) {
  const date = new Date(value);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);

  if (diffMinutes < 1) return "الآن";
  if (diffMinutes < 60) return `منذ ${diffMinutes} د`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `منذ ${diffHours} س`;

  return new Intl.DateTimeFormat("ar-SY", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatMessageTime(value: string) {
  return new Intl.DateTimeFormat("ar-SY", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function getRoleLabel(role: AppRole) {
  return ROLE_LABELS_AR[role];
}

export function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`;
}

export function truncateMessage(body: string, max = 56) {
  const trimmed = body.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max).trim()}…`;
}

export function getConversationTitle(conversation: ChatConversationSummary) {
  if (conversation.conversation_type === "group") {
    return conversation.title ?? conversation.other_user_name ?? "مجموعة";
  }
  return conversation.other_user_name ?? "محادثة";
}

export function getConversationSubtitle(conversation: ChatConversationSummary) {
  if (conversation.is_global) {
    return "جميع مستخدمي النظام";
  }
  if (conversation.conversation_type === "group") {
    return "مجموعة";
  }
  if (conversation.other_user_role) {
    return getRoleLabel(conversation.other_user_role);
  }
  return "";
}

export function isGroupConversation(conversation: ChatConversationSummary) {
  return conversation.conversation_type === "group";
}
