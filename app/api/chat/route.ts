// TODO: AI SDK Warning (google.generative-ai / gemini-3-flash-preview): The feature "specificationVersion" is used in a compatibility mode. Using v2 specification compatibility mode. Some features may not be available.

import { google, GoogleGenerativeAIProviderOptions } from "@ai-sdk/google";
import { generateText } from "ai";

export const maxDuration = 30;

// 型定義
type ChatRequestBody = {
  messages: any[];
  answer?: string;
  hints?: string[];
};

type ChatResponse = {
  message: string;
  answer: string;
  hints: string[];
};

// 特殊コマンド定数
const COMMAND_SHOW_ANSWER = "正解を表示";
const COMMAND_GENERATE_HINT = "次のヒントを生成";

// ヘルパー関数: メッセージからテキスト部分を抽出
function extractTextFromMessage(message: any): string {
  return (
    message.content
      ?.filter((part: any) => part.type === "text")
      .map((part: any) => part.text)
      .join(" ") || ""
  );
}

export async function POST(req: Request): Promise<Response> {
  const { messages, answer, hints }: ChatRequestBody = await req.json();

  console.log(messages, answer, hints);

  // 初回リクエスト: 問題に対する正解と最初のヒントを生成
  const isInitialRequest = !answer && !hints;
  if (isInitialRequest) {
    const lastMessage = messages[messages.length - 1];
    const question = extractTextFromMessage(lastMessage);

    if (!question) {
      return Response.json(
        { error: "Bad Request: Question text is required." },
        { status: 400 },
      );
    }

    const answerResult = await generateText({
      model: google("gemini-3-flash-preview"),
      prompt: `あなたはパーソナルコーチとして次のユーザーから提示された問題に対する正解を理由付きで生成してください。\n\n問題: ${question}\n 正解: `,
    });

    const generatedAnswer = answerResult.text;

    const hintResult = await generateText({
      model: google("gemini-3-flash-preview"),
      prompt: `あなたはパーソナルコーチとして次のユーザーから提示された問題と正解に対して、答えに近づくための最初のヒントを生成してください。直接答えを言わず、考え方のヒントを提供してください。\n\n問題: ${question}\n正解: ${generatedAnswer}\nヒント: `,
    });

    const firstHint = hintResult.text;

    return Response.json({
      message: firstHint,
      answer: generatedAnswer,
      hints: [firstHint],
    });
  }

  // 以降は answer と hints が存在する前提
  if (!answer || !hints) {
    return Response.json(
      {
        error:
          "Bad Request: Invalid request. Answer and hints are required for subsequent requests.",
      },
      { status: 400 },
    );
  }

  const lastMessage = messages[messages.length - 1];
  const lastMessageText = extractTextFromMessage(lastMessage);

  // 次のヒント生成リクエスト
  if (lastMessageText === COMMAND_GENERATE_HINT) {
    const firstMessage = messages[0];
    const questionText = extractTextFromMessage(firstMessage);

    const nextHintResult = await generateText({
      model: google("gemini-3-flash-preview"),
      prompt: `あなたはパーソナルコーチとして次の問題と正解に対して、より具体的で、正解に近づける新しいヒントを1つ生成してください。\n\n問題: ${questionText}\n正解: ${answer}\n 既存のヒント: ${hints.map((h: string, i: number) => `${i + 1}. ${h}`).join("\n")}`,
    });

    const newHint = nextHintResult.text;
    const updatedHints = [...hints, newHint];

    return Response.json({
      message: newHint,
      answer,
      hints: updatedHints,
    });
  }

  // 正解表示リクエスト
  if (lastMessageText === COMMAND_SHOW_ANSWER) {
    return Response.json({
      message: answer,
      answer,
      hints,
    });
  }

  // 通常の会話: ユーザーの質問に応答
  const contextInfo = `問題: ${answer}\n今まで提示したヒント: ${hints.map((h: string, i: number) => `${i + 1}. ${h}`).join("\n")}`;

  const conversationResult = await generateText({
    model: google("gemini-3-flash-preview"),
    system: `あなたはパーソナルコーチとして今までの会話の流れを汲んで、ユーザーの質問に応答してください。\n問題の正解とヒントの情報を参考にしながら、ユーザーが理解を深められるようサポートしてください。\n${contextInfo}\nそれに対する回答: `,
    messages: messages,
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
