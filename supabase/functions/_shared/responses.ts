import { createOpenAI } from "npm:@ai-sdk/openai@4";
import { streamText, type ModelMessage } from "npm:ai@7";

import {
  createLovableAiGatewayRunIdFetch,
  getLovableAiGatewayRunId,
  withLovableAiGatewayRunIdHeader,
} from "./run-id.ts";

export { getLovableAiGatewayResponseHeaders, withLovableAiGatewayRunIdHeader } from "./run-id.ts";

export function createResponsesCall<TOutput = never>(
  request: Request,
  config: {
    baseURL: string;
    apiKey: string;
    model: string;
    reasoningEffort?: "low" | "medium" | "high" | "xhigh" | "max";
  },
  messages: ModelMessage[],
  instructions?: string,
  output?: Parameters<typeof streamText<Record<string, never>, TOutput>>[0]["output"],
) {
  const runIdFetch = createLovableAiGatewayRunIdFetch(getLovableAiGatewayRunId(request));
  const provider = createOpenAI({
    baseURL: `${config.baseURL.replace(/\/+$/, "").replace(/\/v1$/, "")}/v1`,
    apiKey: config.apiKey,
    headers: {
      "Lovable-API-Key": config.apiKey,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
    fetch: runIdFetch.fetch,
  });

  const reasoning = config.model !== "openai/chat-latest";
  const result = streamText({
    model: provider.responses(config.model),
    ...(instructions ? { instructions } : {}),
    ...(output ? { output } : {}),
    messages,
    abortSignal: request.signal,
    providerOptions: {
      openai: {
        store: false,
        ...(reasoning
          ? {
              forceReasoning: true,
              reasoningEffort: config.reasoningEffort ?? "medium",
              reasoningSummary: "auto",
              include: ["reasoning.encrypted_content"],
            }
          : {}),
      },
    },
  });

  return {
    result,
    gateway: runIdFetch,
    response: () =>
      withLovableAiGatewayRunIdHeader(
        result.toUIMessageStreamResponse({ sendReasoning: true }),
        runIdFetch,
      ),
  };
}