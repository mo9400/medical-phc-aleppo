import type { AppRole } from "@/lib/supabase/types";

export type ChatConversationType = "direct" | "group";

export type ChatContact = {
  id: string;
  full_name: string;
  role: AppRole;
  center_id: string | null;
};

export type ChatConversationSummary = {
  conversation_id: string;
  conversation_type: ChatConversationType;
  title: string | null;
  is_global: boolean;
  other_user_id: string | null;
  other_user_name: string | null;
  other_user_role: AppRole | null;
  last_message_body: string | null;
  last_message_at: string | null;
  unread_count: number;
};

export type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name?: string | null;
  body: string;
  created_at: string;
};

export type ChatViewer = {
  id: string;
  full_name: string;
  role: AppRole;
};
