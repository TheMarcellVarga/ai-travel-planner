import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlannerWorkspace } from "@/components/planner/planner-workspace";
import { createTripGeneration } from "@/lib/planner/generate-routes";
import { interpretTripIntent } from "@/lib/planner/intent";

vi.mock("@/components/planner/route-globe", () => ({ RouteGlobe: () => null }));

describe("planner modes", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("defaults to the free algorithm and explains unavailable AI", () => {
    render(<PlannerWorkspace initialGeneration={null} />);
    expect(screen.getByRole("button", { name: "Algorithm mode" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "AI mode" })).toBeDisabled();
    expect(screen.getByText("AI is unavailable here. Algorithm planning works without it.")).toBeVisible();
    expect(screen.getByText("No AI usage")).toBeVisible();
    expect(screen.getByText("Brief interpretation")).toBeVisible();
  });

  it("sends the selected mode and shows actual fallback after an AI request", async () => {
    const generation = createTripGeneration(interpretTripIntent({ prompt: "Forest switchbacks" }));
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ...generation, generationId: generation.id,
      agentRun: { mode: "model", executedMode: "algorithm", status: "fallback", fallbackReason: "timeout", agentVersion: "test", latencyMs: 10 }
    })));
    vi.stubGlobal("fetch", fetcher);
    render(<PlannerWorkspace initialGeneration={null} aiAvailable />);
    fireEvent.click(screen.getByRole("button", { name: "AI mode" }));
    expect(screen.getByText(/Sends your brief to OpenAI/)).toBeVisible();
    fireEvent.change(screen.getByLabelText("What kind of trip?"), { target: { value: "Forest switchbacks" } });
    fireEvent.click(screen.getByRole("button", { name: "Compose new routes" }));
    await waitFor(() => expect(screen.getByText("AI timed out. Planned with Algorithm.")).toBeVisible());
    expect(JSON.parse(fetcher.mock.calls[0][1].body).mode).toBe("ai");
  });

  it("keeps AI telemetry inside route reasoning and starts new planning in Algorithm mode", () => {
    const generation = createTripGeneration(interpretTripIntent({ prompt: "Forest switchbacks" }));
    generation.agentRun = {
      mode: "model", executedMode: "ai", status: "complete", agentVersion: "test", latencyMs: 10,
      modelId: "test-model", modelConfidence: 0.9,
      usage: { inputTokens: 80, outputTokens: 20, totalTokens: 100 },
      assumptions: ["Interpretation confidence is not route feasibility."]
    };
    render(<PlannerWorkspace initialGeneration={generation} aiAvailable />);
    expect(screen.getByText("AI interpreted your brief; Algorithm ranked the routes.")).toBeVisible();
    const details = screen.getByText("AI details").closest("details");
    expect(details).not.toHaveAttribute("open");
    expect(details?.parentElement?.closest("details")?.querySelector("summary")?.textContent).toContain("Why this route");
    expect(screen.getByText("test-model")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Route controls" }));
    expect(screen.getByRole("button", { name: "Algorithm mode" })).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps explicit interests and drops inferred AI interests when switching to Algorithm", async () => {
    const prompt = "Forest switchbacks";
    const generation = createTripGeneration(interpretTripIntent({ prompt, wishTags: ["surf", "mtb"] }));
    const fetcher = vi.fn().mockImplementation(async () => new Response(JSON.stringify({
      ...generation,
      generationId: generation.id,
      agentRun: { mode: "model", executedMode: "ai", status: "complete", agentVersion: "test", latencyMs: 10 }
    })));
    vi.stubGlobal("fetch", fetcher);
    render(<PlannerWorkspace initialGeneration={null} aiAvailable />);
    fireEvent.click(screen.getByRole("button", { name: "AI mode" }));
    fireEvent.change(screen.getByLabelText("What kind of trip?"), { target: { value: prompt } });
    fireEvent.click(screen.getByText("Trip preferences", { exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Surf" }));
    fireEvent.click(screen.getByRole("button", { name: "Compose new routes" }));
    await screen.findByText("AI interpreted your brief; Algorithm ranked the routes.");

    fireEvent.click(screen.getByRole("button", { name: "Route controls" }));
    fireEvent.click(screen.getByRole("button", { name: "Algorithm mode" }));
    fireEvent.click(screen.getByRole("button", { name: "Compose new routes" }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toMatchObject({ mode: "algorithm", wishTags: ["surf"] });
  });
});
