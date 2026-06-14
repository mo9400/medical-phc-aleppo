"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  ChatContact,
  ChatConversationSummary,
  ChatMessage,
  ChatViewer,
} from "@/lib/chat/types";
import { ConversationList } from "@/components/chat/conversation-list";
import { ChatPanel } from "@/components/chat/chat-panel";
import { mergeGeneralConversation } from "@/lib/chat/bootstrap";
import { GENERAL_CHAT_ID } from "@/lib/chat/constants";
import {
  ensureGeneralChatAction,
  startDirectChatQuick,
} from "@/app/dashboard/messages/actions";

type ChatAppProps = {
  viewer: ChatViewer;
  initialConversations: ChatConversationSummary[];
  initialContacts: ChatContact[];
  initialMessages: ChatMessage[];
  initialConversationId: string | null;
  generalChatReady: boolean;
  setupError: string | null;
};

export function ChatApp({
  viewer,
  initialConversations,
  initialContacts,
  initialMessages,
  initialConversationId,
  generalChatReady,
  setupError,
}: ChatAppProps) {
  const [conversations, setConversations] = useState(() =>
    mergeGeneralConversation(initialConversations),
  );
  const [contacts] = useState(initialContacts);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    initialConversationId,
  );
  const [messagesByConversation, setMessagesByConversation] = useState<
    Record<string, ChatMessage[]>
  >(() => {
    if (!initialConversationId) return {};
    return { [initialConversationId]: initialMessages };
  });
  const [isStartingChat, startChatTransition] = useTransition();

  const activeConversation = useMemo(
    () => conversations.find((item) => item.conversation_id === activeConversationId) ?? null,
    [activeConversationId, conversations],
  );

  const activeMessages = activeConversationId
    ? messagesByConversation[activeConversationId] ?? []
    : [];

  const subscribeToConversation = useCallback(
    (conversationId: string, onInsert: (message: ChatMessage) => void) => {
      const supabase = createClient();
      const channel = supabase
        .channel(`chat:${conversationId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "chat_messages",
            filter: `conversation_id=eq.${conversationId}`,
          },
          (payload) => {
            const message = payload.new as ChatMessage;
            onInsert(message);
          },
        )
        .subscribe();

      return () => {
        void supabase.removeChannel(channel);
      };
    },
    [],
  );

  useEffect(() => {
    setConversations(mergeGeneralConversation(initialConversations));
  }, [initialConversations]);

  useEffect(() => {
    if (generalChatReady && !setupError) return;

    void ensureGeneralChatAction().then((result) => {
      if (!result.ok || !result.conversationId) return;

      setConversations((current) =>
        mergeGeneralConversation(
          current.some((item) => item.conversation_id === GENERAL_CHAT_ID)
            ? current
            : [
                {
                  conversation_id: GENERAL_CHAT_ID,
                  conversation_type: "group" as const,
                  title: "المجموعة العامة",
                  is_global: true,
                  other_user_id: null,
                  other_user_name: "المجموعة العامة",
                  other_user_role: null,
                  last_message_body: null,
                  last_message_at: null,
                  unread_count: 0,
                },
                ...current,
              ],
        ),
      );

      if (!activeConversationId) {
        setActiveConversationId(GENERAL_CHAT_ID);
      }
    });
  }, [generalChatReady, setupError, activeConversationId]);

  const bumpConversation = useCallback((conversationId: string, message: ChatMessage) => {
    setConversations((current) => {
      const existing = current.find((item) => item.conversation_id === conversationId);
      if (!existing) return current;

      const updated: ChatConversationSummary = {
        ...existing,
        last_message_body: message.body,
        last_message_at: message.created_at,
        unread_count:
          message.sender_id === viewer.id ? existing.unread_count : existing.unread_count + 1,
      };

      const rest = current.filter((item) => item.conversation_id !== conversationId);
      return [updated, ...rest];
    });
  }, [viewer.id]);

  const handleIncomingMessage = useCallback(
    (conversationId: string, message: ChatMessage) => {
      if (conversationId === activeConversationId) {
        setMessagesByConversation((current) => ({
          ...current,
          [conversationId]: [...(current[conversationId] ?? []), message],
        }));
      }
      bumpConversation(conversationId, message);
    },
    [activeConversationId, bumpConversation],
  );

  const handleSelectConversation = useCallback(async (conversationId: string) => {
    setActiveConversationId(conversationId);

    if (messagesByConversation[conversationId]) {
      return;
    }

    const supabase = createClient();
    const { data } = await supabase.rpc("get_conversation_messages", {
      conv_id: conversationId,
    });

    setMessagesByConversation((current) => ({
      ...current,
      [conversationId]: (data ?? []) as ChatMessage[],
    }));
  }, [messagesByConversation]);

  const handleStartChat = useCallback((otherUserId: string) => {
    startChatTransition(async () => {
      const result = await startDirectChatQuick(otherUserId);
      if (!result.ok || !result.conversationId) return;

      const contact = contacts.find((item) => item.id === otherUserId);
      if (!contact) return;

      setConversations((current) => {
        if (current.some((item) => item.conversation_id === result.conversationId)) {
          return current;
        }

        const summary: ChatConversationSummary = {
          conversation_id: result.conversationId!,
          conversation_type: "direct",
          title: null,
          is_global: false,
          other_user_id: contact.id,
          other_user_name: contact.full_name,
          other_user_role: contact.role,
          last_message_body: null,
          last_message_at: null,
          unread_count: 0,
        };

        return [summary, ...current];
      });

      setMessagesByConversation((current) => ({
        ...current,
        [result.conversationId!]: current[result.conversationId!] ?? [],
      }));

      setActiveConversationId(result.conversationId);
    });
  }, [contacts]);

  const handleConversationDeleted = useCallback((conversationId: string) => {
    setConversations((current) => {
      const next = current.filter((item) => item.conversation_id !== conversationId);
      const nextActive =
        next.find((item) => item.is_global)?.conversation_id ?? next[0]?.conversation_id ?? null;
      setActiveConversationId(nextActive);
      return next;
    });

    setMessagesByConversation((current) => {
      const next = { ...current };
      delete next[conversationId];
      return next;
    });
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-sy-green-100 bg-white shadow-sm">
      <div className="grid h-full min-h-0 grid-rows-[minmax(0,38%)_minmax(0,1fr)] md:grid-cols-[320px_1fr] md:grid-rows-1">
        <ConversationList
          conversations={conversations}
          contacts={contacts}
          activeConversationId={activeConversationId}
          viewer={viewer}
          onSelectConversation={(conversationId) => {
            void handleSelectConversation(conversationId);
          }}
          onStartChat={async (otherUserId) => {
            handleStartChat(otherUserId);
          }}
          isStartingChat={isStartingChat}
        />
        <ChatPanel
          conversation={activeConversation}
          initialMessages={activeMessages}
          viewer={viewer}
          onMessageSent={(conversationId, message) => {
            setMessagesByConversation((current) => ({
              ...current,
              [conversationId]: [...(current[conversationId] ?? []), message],
            }));
            bumpConversation(conversationId, message);
          }}
          onIncomingMessage={handleIncomingMessage}
          onConversationDeleted={handleConversationDeleted}
          subscribeToConversation={subscribeToConversation}
        />
      </div>
    </div>
  );
}
