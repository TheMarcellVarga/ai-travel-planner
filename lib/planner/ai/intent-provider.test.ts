import { afterEach, describe, expect, it, vi } from "vitest";

import { getAIAvailability, getRuntimeAIProvider, OpenAIIntentProvider } from "@/lib/planner/ai/intent-provider.server";

const interpreted = { wishTags: ["mtb", "hiking"], vibe: "jungle", confidence: 0.88 };
function modelResponse(output: unknown = interpreted) {
  return new Response(JSON.stringify({
    status: "completed",
    output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(output) }] }],
    usage: { input_tokens: 120, output_tokens: 40, total_tokens: 160 }
  }), { status: 200 });
}

describe("server-only AI intent adapter", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

  it("uses the real Responses contract and returns validated semantic preferences and usage", async () => {
    const fetcher = vi.fn().mockResolvedValue(modelResponse());
    const result = await new OpenAIIntentProvider({ apiKey: "test-secret", model: "gpt-4o-mini", fetcher }).interpret("Forest switchbacks and long walks.");
    expect(result).toMatchObject({ status: "complete", interpretation: interpreted, usage: { inputTokens: 120, outputTokens: 40, totalTokens: 160 } });
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/responses");
    const body = JSON.parse(options.body);
    expect(body.store).toBe(false);
    expect(body.max_output_tokens).toBe(512);
    expect(body.text.format).toMatchObject({ type: "json_schema", strict: true });
    expect(JSON.stringify(result)).not.toContain("test-secret");
  });

  it.each([
    [{ ...interpreted, price: 1 }, "invalid_output"],
    [{ ...interpreted, wishTags: ["bypass-borders"] }, "invalid_output"],
    [{ ...interpreted, confidence: 0.1 }, "low_confidence"]
  ])("rejects untrusted model output without exposing it", async (output, reason) => {
    const result = await new OpenAIIntentProvider({ apiKey: "test", model: "test-model", fetcher: vi.fn().mockResolvedValue(modelResponse(output)) }).interpret("Travel");
    expect(result).toMatchObject({ status: "fallback", reason, usage: { totalTokens: 160 } });
    expect(result).not.toHaveProperty("interpretation");
  });

  it("handles refusal and provider errors without returning raw messages", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: "private trace" }] }]
    })));
    const provider = new OpenAIIntentProvider({ apiKey: "test", model: "test", fetcher });
    expect(await provider.interpret("Travel")).toMatchObject({ status: "fallback", reason: "refused" });
    fetcher.mockRejectedValue(new Error("private provider details"));
    expect(await provider.interpret("Travel")).toEqual({ status: "fallback", reason: "provider_error", modelId: "test" });
  });

  it("aborts a timed-out request without retrying", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn((_url, options) => new Promise<Response>((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    const pending = new OpenAIIntentProvider({ apiKey: "test", model: "test", fetcher, timeoutMs: 50 }).interpret("Travel");
    await vi.advanceTimersByTimeAsync(51);
    expect(await pending).toMatchObject({ status: "fallback", reason: "timeout" });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("never enables live calls in tests or CI even with credentials and the flag", () => {
    vi.stubEnv("ROUTE_AI_ENABLED", "true"); vi.stubEnv("OPENAI_API_KEY", "test");
    expect(getRuntimeAIProvider()).toBeUndefined();
    expect(getAIAvailability()).toMatchObject({ available: false });
    vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("CI", "true");
    expect(getRuntimeAIProvider()).toBeUndefined();
  });

  it("requires opt-in configuration and managed authentication in production", () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("CI", "");
    vi.stubEnv("ROUTE_AI_ENABLED", "false"); vi.stubEnv("OPENAI_API_KEY", "test");
    expect(getAIAvailability("supabase").available).toBe(false);
    vi.stubEnv("ROUTE_AI_ENABLED", "true");
    expect(getAIAvailability("demo")).toMatchObject({ available: false, reason: "sign_in_required" });
    expect(getAIAvailability("supabase").available).toBe(true);
  });
});
