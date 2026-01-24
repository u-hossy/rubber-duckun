// TODO: 条件分岐まわりを後でリファクタリングする
// TODO: AI SDK Warning (google.generative-ai / gemini-3-flash-preview): The feature "specificationVersion" is used in a compatibility mode. Using v2 specification compatibility mode. Some features may not be available.

import { google, GoogleGenerativeAIProviderOptions } from "@ai-sdk/google";
import { convertToModelMessages, generateText } from "ai";

export const maxDuration = 30;

export async function POST(req: Request): Promise<Response> {
  const { messages, answer, hints, requestType } = await req.json();

  console.log(messages, answer, hints, requestType);

  // 初回リクエスト: 問題に対する正解と最初のヒントを生成
  if (requestType === "initialRequest") {
    const lastMessage = messages[messages.length - 1];
    const question = lastMessage.content
      ?.filter((part: any) => part.type === "text")
      .map((part: any) => part.text)
      .join(" ");

    if (question) {
      const answerResult = await generateText({
        model: google("gemini-3-flash-preview"),
        prompt: `次のユーザーから提示された問題に対する正解を理由付きで生成してください。\n\n問題: ${question}`,
      });

      const generatedAnswer = answerResult.text;

      const hintResult = await generateText({
        model: google("gemini-3-flash-preview"),
        prompt: `次のユーザーから提示された問題と正解に対して、答えに近づくための最初のヒントを生成してください。直接答えを言わず、考え方のヒントを提供してください。\n\n問題: ${question}\n正解: ${generatedAnswer}`,
      });

      const firstHint = hintResult.text;

      return Response.json({
        message: firstHint,
        answer: generatedAnswer,
        hints: [firstHint],
      });
    }
  }

  // 次のヒント生成リクエスト
  if (requestType === "generateNextHint" && hints && answer) {
    const firstMessage = messages[0];
    const question = firstMessage.parts
      ?.filter((part: any) => part.type === "text")
      .map((part: any) => part.text)
      .join(" ");

    const nextHintResult = await generateText({
      model: google("gemini-3-flash-preview"),
      prompt: `次の問題と正解に対して、既存のヒントよりも踏み込んだ新しいヒントを生成してください。
      
問題: ${question}
正解: ${answer}
既存のヒント:
${hints.map((h: string, i: number) => `${i + 1}. ${h}`).join("\n")}

より具体的で、正解に近づける新しいヒントを1つ生成してください。`,
    });

    const newHint = nextHintResult.text;
    const updatedHints = [...hints, newHint];

    return Response.json({
      message: newHint,
      answer,
      hints: updatedHints,
    });
  }

  // デフォルト: ユーザーの任意質問に応答
  // 履歴が参照されているか確認（メッセージが2つ以上あるか）
  const hasHistory = messages.length > 1;
  if (hasHistory && hints && answer) {
    // コンテキスト情報を作成
    const contextInfo = `
【問題の正解】
${answer}

【これまでに提供されたヒント】
${hints.map((h: string, i: number) => `${i + 1}. ${h}`).join("\n")}`;
    const systemMessage = {
      role: "system" as const,
      content: `今までの会話の流れを汲んで、ユーザーの質問に応答してください。
問題の正解とヒントの情報を参考にしながら、ユーザーが理解を深められるようサポートしてください。

${contextInfo}`,
    };

    const messagesWithContext = [systemMessage, ...messages];

    const conversationResult = await generateText({
      model: google("gemini-3-flash-preview"),
      prompt: await convertToModelMessages(messagesWithContext),
      providerOptions: {
        google: {
          thinkingConfig: {
            includeThoughts: true,
            thinkingLevel: "high",
          },
        } satisfies GoogleGenerativeAIProviderOptions,
      },
    });

    return Response.json({
      message: conversationResult.text,
      answer,
      hints,
    });
  }

  // 履歴がない状態でデフォルト処理に到達 = リクエストが不正
  return Response.json(
    {
      error:
        "Bad Request: Invalid request. Please use 'initialRequest' for the first message or ensure conversation history, answer and hints exist.",
    },
    { status: 400 },
  );
}
