"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function MessagesNavBadge() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const supabase = createClient();

    async function loadCount() {
      const { data, error } = await supabase.rpc("get_my_chat_conversations");
      if (error || !data) return;
      const total = (data as { unread_count: number }[]).reduce(
        (sum, item) => sum + Number(item.unread_count ?? 0),
        0,
      );
      setCount(total);
    }

    void loadCount();

    const channel = supabase
      .channel("chat-nav-badge")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        () => {
          void loadCount();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  if (count <= 0) return null;

  return (
    <span className="mr-auto inline-flex min-w-5 items-center justify-center rounded-full bg-sy-red px-1.5 py-0.5 text-[10px] font-bold text-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}
