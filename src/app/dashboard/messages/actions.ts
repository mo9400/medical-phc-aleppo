"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { ensureGeneralChatMembershipForCurrentUser } from "@/lib/chat/ensure-server";
import { deleteDirectChatForCurrentUser } from "@/lib/chat/delete-server";
import { GENERAL_CHAT_ID } from "@/lib/chat/constants";
import { createClient } from "@/lib/supabase/server";

const messageSchema = z.object({
  conversationId: z.string().uuid("معرف المحادثة غير صالح"),
  body: z.string().trim().min(1, "الرسالة فارغة").max(4000, "الرسالة طويلة جداً"),
});

const conversationSchema = z.object({
  otherUserId: z.string().uuid("معرف المستخدم غير صالح"),
});

export type ChatActionState = {
  ok: boolean;
  message?: string;
  conversationId?: string;
};

export async function startDirectChatAction(
  _prev: ChatActionState,
  formData: FormData,
): Promise<ChatActionState> {
  await requireAuth();

  const parsed = conversationSchema.safeParse({
    otherUserId: formData.get("otherUserId"),
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_or_create_direct_chat", {
    other_user_id: parsed.data.otherUserId,
  });

  if (error || !data) {
    return {
      ok: false,
      message: error?.message ?? "تعذر بدء المحادثة",
    };
  }

  revalidatePath("/dashboard/messages");
  return { ok: true, conversationId: data as string };
}

export async function sendChatMessageAction(
  _prev: ChatActionState,
  formData: FormData,
): Promise<ChatActionState> {
  const profile = await requireAuth();

  const parsed = messageSchema.safeParse({
    conversationId: formData.get("conversationId"),
    body: formData.get("body"),
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" };
  }

  const supabase = await createClient();
  const ensure = await ensureGeneralChatMembershipForCurrentUser();
  if (!ensure.ok) {
    return { ok: false, message: ensure.error ?? "تعذر تجهيز المجموعة العامة." };
  }

  const { error } = await supabase.from("chat_messages").insert({
    conversation_id: parsed.data.conversationId,
    sender_id: profile.id,
    body: parsed.data.body,
  });

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/dashboard/messages");
  return { ok: true, conversationId: parsed.data.conversationId };
}

export async function markChatConversationReadAction(conversationId: string) {
  const profile = await requireAuth();

  const parsed = z.string().uuid().safeParse(conversationId);
  if (!parsed.success) {
    return { ok: false };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("chat_participants")
    .update({ last_read_at: new Date().toISOString() })
    .eq("conversation_id", parsed.data)
    .eq("user_id", profile.id);

  if (error) {
    return { ok: false };
  }

  revalidatePath("/dashboard/messages");
  return { ok: true };
}

export async function sendChatMessageQuick(
  conversationId: string,
  body: string,
): Promise<ChatActionState> {
  const formData = new FormData();
  formData.set("conversationId", conversationId);
  formData.set("body", body);
  return sendChatMessageAction({ ok: true }, formData);
}

export async function startDirectChatQuick(otherUserId: string): Promise<ChatActionState> {
  const formData = new FormData();
  formData.set("otherUserId", otherUserId);
  return startDirectChatAction({ ok: true }, formData);
}

export async function ensureGeneralChatAction(): Promise<ChatActionState> {
  const ensure = await ensureGeneralChatMembershipForCurrentUser();

  if (!ensure.ok) {
    return {
      ok: false,
      message: ensure.error ?? "تعذر تفعيل المجموعة العامة.",
    };
  }

  revalidatePath("/dashboard/messages");
  return { ok: true, conversationId: GENERAL_CHAT_ID };
}

export async function deleteChatConversationAction(
  conversationId: string,
): Promise<ChatActionState> {
  const parsed = z.string().uuid().safeParse(conversationId);
  if (!parsed.success) {
    return { ok: false, message: "معرف المحادثة غير صالح." };
  }

  const result = await deleteDirectChatForCurrentUser(parsed.data);
  if (!result.ok) {
    return { ok: false, message: result.error ?? "تعذر حذف المحادثة." };
  }

  revalidatePath("/dashboard/messages");
  return { ok: true };
}
