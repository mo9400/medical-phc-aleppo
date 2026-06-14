"use client";

import clsx from "clsx";
import { SendHorizontal, Trash2, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  formatMessageTime,
  getConversationSubtitle,
  getConversationTitle,
  getInitials,
  isGroupConversation,
} from "@/lib/chat/helpers";
import type { ChatConversationSummary, ChatMessage, ChatViewer } from "@/lib/chat/types";
import {
  deleteChatConversationAction,
  markChatConversationReadAction,
  sendChatMessageQuick,
} from "@/app/dashboard/messages/actions";

type ChatPanelProps = {
  conversation: ChatConversationSummary | null;
  initialMessages: ChatMessage[];
  viewer: ChatViewer;
  onMessageSent: (conversationId: string, message: ChatMessage) => void;
  onIncomingMessage: (conversationId: string, message: ChatMessage) => void;
  onConversationDeleted: (conversationId: string) => void;
  subscribeToConversation: (
    conversationId: string,
    onInsert: (message: ChatMessage) => void,
  ) => () => void;
};

export function ChatPanel({
  conversation,
  initialMessages,
  viewer,
  onMessageSent,
  onIncomingMessage,
  onConversationDeleted,
  subscribeToConversation,
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isGroup = conversation ? isGroupConversation(conversation) : false;
  const title = conversation ? getConversationTitle(conversation) : "";
  const subtitle = conversation ? getConversationSubtitle(conversation) : "";

  useEffect(() => {
    setMessages(initialMessages);
    setDraft("");
    setError(null);
  }, [conversation?.conversation_id, initialMessages]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [messages, conversation?.conversation_id]);

  useEffect(() => {
    if (!conversation) return;

    void markChatConversationReadAction(conversation.conversation_id);

    return subscribeToConversation(conversation.conversation_id, (message) => {
      void enrichAndAppendMessage(message);
    });
  }, [conversation, subscribeToConversation, viewer.id]);

  async function enrichAndAppendMessage(message: ChatMessage) {
    let enriched = message;

    if (isGroup && !message.sender_name) {
      const supabase = createClient();
      const { data } = await supabase.rpc("get_chat_sender_name", {
        target_user_id: message.sender_id,
      });
      enriched = { ...message, sender_name: data ?? "مستخدم" };
    }

    setMessages((current) => {
      if (current.some((item) => item.id === enriched.id)) {
        return current;
      }
      return [...current, enriched];
    });

    if (!conversation) return;

    onMessageSent(conversation.conversation_id, enriched);

    if (enriched.sender_id !== viewer.id) {
      onIncomingMessage(conversation.conversation_id, enriched);
      void markChatConversationReadAction(conversation.conversation_id);
    }
  }

  const groupedMessages = useMemo(() => messages, [messages]);

  if (!conversation) {
    return (
      <div className="flex h-full min-h-0 flex-col items-center justify-center px-6 text-center">
        <div className="max-w-sm">
          <h3 className="text-lg font-bold text-slate-800">اختر محادثة</h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            اختر المجموعة العامة للتواصل مع جميع المستخدمين، أو محادثة خاصة مع أحد الزملاء.
          </p>
        </div>
      </div>
    );
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    const conversationId = conversation?.conversation_id;
    if (!body || isPending || !conversationId) return;

    startTransition(async () => {
      const result = await sendChatMessageQuick(conversationId, body);
      if (!result.ok) {
        setError(result.message ?? "تعذر إرسال الرسالة");
        return;
      }

      setDraft("");
      setError(null);
      textareaRef.current?.focus();
    });
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function handleDeleteConversation() {
    if (!conversation || conversation.is_global || isGroup) return;

    const confirmed = window.confirm(
      `هل تريد حذف محادثة "${title}"؟\nسيتم حذف جميع الرسائل ولن يظهر المحادثة للطرفين.`,
    );
    if (!confirmed) return;

    startDeleteTransition(async () => {
      const result = await deleteChatConversationAction(conversation.conversation_id);
      if (!result.ok) {
        setError(result.message ?? "تعذر حذف المحادثة");
        return;
      }

      onConversationDeleted(conversation.conversation_id);
    });
  }

  const canDelete = conversation && !conversation.is_global && !isGroup;

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-3 border-b border-sy-green-100 px-4 py-4 md:px-5">
        {isGroup ? (
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-sy-gold-light text-sy-green-800 ring-2 ring-sy-gold/40">
            <Users className="h-5 w-5" />
          </div>
        ) : (
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-sy-green-100 text-sm font-bold text-sy-green-800">
            {getInitials(title)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold text-slate-800">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        {canDelete ? (
          <button
            type="button"
            onClick={handleDeleteConversation}
            disabled={isDeleting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
            title="حذف المحادثة"
          >
            <Trash2 className="h-4 w-4" />
            <span className="hidden sm:inline">حذف المحادثة</span>
          </button>
        ) : null}
      </header>

      <div
        ref={messagesContainerRef}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-gradient-to-b from-sy-green-50/40 to-white px-4 py-4 md:px-5"
      >
        {groupedMessages.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <p className="rounded-full bg-white px-4 py-2 text-sm text-slate-500 shadow-sm">
              {conversation.is_global
                ? "المجموعة العامة جاهزة. اكتب رسالتك الأولى للجميع."
                : "لا توجد رسائل بعد. ابدأ المحادثة الآن."}
            </p>
          </div>
        ) : (
          groupedMessages.map((message) => {
            const isMine = message.sender_id === viewer.id;
            return (
              <div
                key={message.id}
                className={clsx("flex", isMine ? "justify-start" : "justify-end")}
              >
                <div
                  className={clsx(
                    "max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm",
                    isMine
                      ? "rounded-br-md bg-sy-green text-white"
                      : "rounded-bl-md border border-sy-green-100 bg-white text-slate-800",
                  )}
                >
                  {isGroup && !isMine ? (
                    <p className="mb-1 text-xs font-semibold text-sy-green-700">
                      {message.sender_name ?? "مستخدم"}
                    </p>
                  ) : null}
                  {isGroup && isMine ? (
                    <p className="mb-1 text-xs font-semibold text-white/80">أنت</p>
                  ) : null}
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.body}</p>
                  <p
                    className={clsx(
                      "mt-1 text-[11px]",
                      isMine ? "text-white/75" : "text-slate-400",
                    )}
                  >
                    {formatMessageTime(message.created_at)}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <footer className="shrink-0 border-t border-sy-green-100 p-4 md:p-5">
        {error ? (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        ) : null}
        <form onSubmit={handleSubmit} className="flex items-end gap-3">
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder={conversation.is_global ? "اكتب رسالة للمجموعة العامة..." : "اكتب رسالتك..."}
            className="field-input min-h-[52px] resize-none text-sm"
          />
          <button
            type="submit"
            disabled={isPending || draft.trim().length === 0}
            className="btn-primary inline-flex h-[52px] min-w-[52px] gap-2 px-4 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <SendHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">إرسال</span>
          </button>
        </form>
      </footer>
    </section>
  );
}
