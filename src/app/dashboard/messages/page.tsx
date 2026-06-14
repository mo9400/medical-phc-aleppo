import { requireAuth } from "@/lib/auth";
import { bootstrapChatData, getChatContacts, getConversationMessages } from "@/lib/chat/queries";
import { GENERAL_CHAT_ID } from "@/lib/chat/constants";
import { ChatApp } from "@/components/chat/chat-app";

type SearchParams =
  | Record<string, string | string[] | undefined>
  | Promise<Record<string, string | string[] | undefined>>;

function asSingle(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const profile = await requireAuth();
  const params = await Promise.resolve(searchParams);
  const requestedConversationId = asSingle(params.conversation);

  const [{ conversations, setupError, generalChatReady }, contacts] = await Promise.all([
    bootstrapChatData(),
    getChatContacts(),
  ]);

  const initialConversationId =
    requestedConversationId &&
    conversations.some((item) => item.conversation_id === requestedConversationId)
      ? requestedConversationId
      : conversations.find((item) => item.is_global)?.conversation_id ??
        conversations[0]?.conversation_id ??
        GENERAL_CHAT_ID;

  const initialMessages = initialConversationId
    ? await getConversationMessages(initialConversationId)
    : [];

  return (
    <div className="flex h-[calc(100dvh-11rem)] min-h-[420px] flex-col gap-4 md:h-[calc(100dvh-12rem)]">
      <div className="shrink-0">
        <h2 className="text-xl font-bold text-slate-800">الرسائل</h2>
        <p className="mt-1 text-sm text-slate-600">
          المجموعة العامة لجميع المستخدمين، ومحادثات خاصة مع الزملاء ومديري المراكز.
        </p>
      </div>

      {setupError ? (
        <div className="shrink-0 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          تعذر تجهيز المجموعة العامة: {setupError}. تأكد من وجود{" "}
          <code className="rounded bg-white px-1">SUPABASE_SERVICE_ROLE_KEY</code> في{" "}
          <code className="rounded bg-white px-1">.env.local</code>، ثم أعد تحميل الصفحة.
        </div>
      ) : null}

      <div className="min-h-0 flex-1">
        <ChatApp
        viewer={{
          id: profile.id,
          full_name: profile.full_name,
          role: profile.role,
        }}
        initialConversations={conversations}
        initialContacts={contacts}
        initialMessages={initialMessages}
        initialConversationId={initialConversationId}
        generalChatReady={generalChatReady}
        setupError={setupError}
      />
      </div>
    </div>
  );
}
