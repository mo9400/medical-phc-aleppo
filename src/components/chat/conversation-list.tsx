"use client";

import clsx from "clsx";
import { MessageCircle, Search, UserPlus, Users } from "lucide-react";
import { useMemo, useState } from "react";
import {
  formatChatTimestamp,
  getConversationSubtitle,
  getConversationTitle,
  getInitials,
  getRoleLabel,
  isGroupConversation,
  truncateMessage,
} from "@/lib/chat/helpers";
import type { ChatContact, ChatConversationSummary, ChatViewer } from "@/lib/chat/types";

type ConversationListProps = {
  conversations: ChatConversationSummary[];
  contacts: ChatContact[];
  activeConversationId: string | null;
  viewer: ChatViewer;
  onSelectConversation: (conversationId: string) => void;
  onStartChat: (otherUserId: string) => Promise<void>;
  isStartingChat: boolean;
};

export function ConversationList({
  conversations,
  contacts,
  activeConversationId,
  viewer,
  onSelectConversation,
  onStartChat,
  isStartingChat,
}: ConversationListProps) {
  const [query, setQuery] = useState("");
  const [showContacts, setShowContacts] = useState(false);

  const filteredConversations = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return conversations;
    return conversations.filter((item) =>
      getConversationTitle(item).toLowerCase().includes(normalized),
    );
  }, [conversations, query]);

  const filteredContacts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const existingIds = new Set(
      conversations
        .filter((item) => item.conversation_type === "direct" && item.other_user_id)
        .map((item) => item.other_user_id as string),
    );
    const available = contacts.filter((contact) => contact.id !== viewer.id);
    if (!normalized) return available;
    return available.filter((contact) =>
      contact.full_name.toLowerCase().includes(normalized),
    );
  }, [contacts, conversations, query, viewer.id]);

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden border-l border-sy-green-100">
      <div className="shrink-0 border-b border-sy-green-100 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-800">المحادثات</h3>
            <p className="text-xs text-slate-500">رسائل خاصة والمجموعة العامة</p>
          </div>
          <button
            type="button"
            onClick={() => setShowContacts((value) => !value)}
            className="inline-flex items-center gap-1 rounded-xl border border-sy-green-200 bg-sy-green-50 px-3 py-2 text-xs font-semibold text-sy-green-800 transition hover:bg-sy-green-100"
          >
            <UserPlus className="h-4 w-4" />
            {showContacts ? "إخفاء" : "محادثة جديدة"}
          </button>
        </div>

        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ابحث عن محادثة أو مستخدم..."
            className="field-input pr-10 text-sm"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {showContacts ? (
          <div className="space-y-1">
            <p className="px-2 pb-2 text-xs font-semibold text-slate-500">جهات الاتصال</p>
            {filteredContacts.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">
                لا توجد جهات اتصال متاحة
              </p>
            ) : (
              filteredContacts.map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  disabled={isStartingChat}
                  onClick={() => onStartChat(contact.id)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-right transition hover:bg-sy-green-50 disabled:opacity-60"
                >
                  <Avatar name={contact.full_name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {contact.full_name}
                    </p>
                    <p className="text-xs text-slate-500">{getRoleLabel(contact.role)}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-4 py-10 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sy-green-50 text-sy-green">
              <MessageCircle className="h-7 w-7" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-700">لا توجد محادثات بعد</p>
              <p className="mt-1 text-xs text-slate-500">
                ستظهر المجموعة العامة تلقائياً، أو ابدأ محادثة خاصة جديدة
              </p>
            </div>
          </div>
        ) : (
          filteredConversations.map((conversation) => {
            const isActive = conversation.conversation_id === activeConversationId;
            const unread = Number(conversation.unread_count ?? 0);
            const title = getConversationTitle(conversation);
            const subtitle = getConversationSubtitle(conversation);
            const isGroup = isGroupConversation(conversation);

            return (
              <button
                key={conversation.conversation_id}
                type="button"
                onClick={() => onSelectConversation(conversation.conversation_id)}
                className={clsx(
                  "mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-right transition",
                  isActive ? "bg-sy-green text-white shadow-sm" : "hover:bg-sy-green-50",
                  conversation.is_global && !isActive && "border border-sy-gold/30 bg-sy-gold-light/20",
                )}
              >
                {isGroup ? (
                  <GroupAvatar active={isActive} globalGroup={conversation.is_global} />
                ) : (
                  <Avatar name={title} active={isActive} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className={clsx("truncate text-sm font-semibold", isActive ? "text-white" : "text-slate-800")}>
                      {title}
                    </p>
                    {conversation.last_message_at ? (
                      <span className={clsx("shrink-0 text-[11px]", isActive ? "text-white/80" : "text-slate-400")}>
                        {formatChatTimestamp(conversation.last_message_at)}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className={clsx("truncate text-xs", isActive ? "text-white/85" : "text-slate-500")}>
                      {conversation.last_message_body
                        ? truncateMessage(conversation.last_message_body)
                        : subtitle || "ابدأ المحادثة الآن"}
                    </p>
                    {unread > 0 ? (
                      <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-sy-red px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {unread > 99 ? "99+" : unread}
                      </span>
                    ) : null}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}

function Avatar({ name, active = false }: { name: string; active?: boolean }) {
  return (
    <div
      className={clsx(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold",
        active ? "bg-white/20 text-white" : "bg-sy-green-100 text-sy-green-800",
      )}
    >
      {getInitials(name)}
    </div>
  );
}

function GroupAvatar({
  active = false,
  globalGroup = false,
}: {
  active?: boolean;
  globalGroup?: boolean;
}) {
  return (
    <div
      className={clsx(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
        active
          ? "bg-white/20 text-white"
          : globalGroup
            ? "bg-sy-gold-light text-sy-green-800 ring-2 ring-sy-gold/40"
            : "bg-sy-green-100 text-sy-green-800",
      )}
    >
      <Users className="h-5 w-5" />
    </div>
  );
}
