"use client";

import { AssistantRuntimeProvider, useLocalRuntime, type ChatModelAdapter } from "@assistant-ui/react";
import { Thread } from "@/components/assistant-ui/thread";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { ThreadListSidebar } from "@/components/assistant-ui/threadlist-sidebar";
import { Separator } from "@/components/ui/separator";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { useRef, useState } from "react";

export const Assistant = () => {
  // answer、hintsを管理（useRefでレンダリングを回避）
  const answerRef = useRef<string | undefined>(undefined);
  const hintsRef = useRef<string[] | undefined>(undefined);
  // ボタン表示制御用のstate
  const [hasAnswerAndHints, setHasAnswerAndHints] = useState(false);

  const adapter: ChatModelAdapter = {
    async run({ messages, abortSignal }) {
      console.log(messages);
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages,
          answer: answerRef.current,
          hints: hintsRef.current,
        }),
        signal: abortSignal,
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.statusText}`);
      }

      const data = await response.json();

      // レスポンスからanswer、hintsを保存
      if (data.answer) {
        answerRef.current = data.answer;
      }
      if (data.hints) {
        hintsRef.current = data.hints;
      }
      // answer と hints が両方存在する場合、ボタンを表示
      if (data.answer && data.hints) {
        setHasAnswerAndHints(true);
      }

      // messageをテキストコンテンツとして返す
      return {
        content: [
          {
            type: "text",
            text: data.message,
          },
        ],
      };
    },
  };

  const runtime = useLocalRuntime(adapter);

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <SidebarProvider>
        <div className="flex h-dvh w-full pr-0.5">
          <ThreadListSidebar />
          <SidebarInset>
            <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
              <SidebarTrigger />
              <Separator orientation="vertical" className="mr-2 h-4" />
              <Breadcrumb>
                <BreadcrumbList>
                  <BreadcrumbItem className="hidden md:block">
                    <BreadcrumbLink
                      href="https://www.assistant-ui.com/docs/getting-started"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Build Your Own ChatGPT UX
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden md:block" />
                  <BreadcrumbItem>
                    <BreadcrumbPage>Starter Template</BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </header>
            <div className="flex-1 overflow-hidden">
              <Thread hasAnswerAndHints={hasAnswerAndHints} />
            </div>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </AssistantRuntimeProvider>
  );
};
