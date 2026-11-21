import type { AgentRunMetadata, AIFallbackReason, PlannerMode } from "@/lib/types";

type PlanningModeControlProps = {
  mode: PlannerMode;
  aiAvailable: boolean;
  aiUnavailableReason?: AIFallbackReason;
  disabled: boolean;
  onChange: (mode: PlannerMode) => void;
};

export function PlanningModeControl({ mode, aiAvailable, aiUnavailableReason, disabled, onChange }: PlanningModeControlProps) {
  const help = mode === "ai"
    ? "Sends your brief to OpenAI for interest matching. AI usage may incur charges."
    : aiAvailable
      ? "Uses your wishes and route rules without AI usage. Normal plan limits apply."
      : aiUnavailableReason === "sign_in_required"
        ? "AI needs a full account. Demo access uses Algorithm."
        : "AI is unavailable here. Algorithm planning works without it.";

  return (
    <fieldset className="planner-mode route-studio-form__field route-studio-form__fieldset" disabled={disabled} aria-describedby="planner-mode-help">
      <legend>Planning mode</legend>
      <div className="route-studio-form__segments route-studio-form__segments--shape">
        <button
          type="button"
          aria-label="Algorithm mode"
          aria-pressed={mode === "algorithm"}
          className={`route-studio-form__segment${mode === "algorithm" ? " route-studio-form__segment--active" : ""}`}
          onClick={() => onChange("algorithm")}
        >
          <strong>Algorithm</strong>
          <span className="planner-mode__description">No AI usage</span>
        </button>
        <button
          type="button"
          aria-label="AI mode"
          aria-pressed={mode === "ai"}
          aria-describedby="planner-mode-help"
          className={`route-studio-form__segment${mode === "ai" ? " route-studio-form__segment--active" : ""}`}
          onClick={() => onChange("ai")}
          disabled={!aiAvailable}
        >
          <strong>AI</strong>
          <span className="planner-mode__description">Brief interpretation</span>
        </button>
      </div>
      <p id="planner-mode-help" className="planner-mode__help">{help}</p>
    </fieldset>
  );
}

function fallbackCopy(reason?: AIFallbackReason) {
  if (reason === "timeout") return "AI timed out. Planned with Algorithm.";
  if (reason === "low_confidence" || reason === "invalid_output" || reason === "refused") {
    return "AI could not interpret this brief reliably. Planned with Algorithm.";
  }
  return "AI was unavailable. Planned with Algorithm.";
}

export function PlanningMethodNote({ run }: { run?: AgentRunMetadata }) {
  if (!run) return null;
  const fallback = run.mode === "model" && run.executedMode !== "ai";
  return (
    <p className={`planner-method${fallback ? " planner-method--fallback" : ""}`} role="status">
      {run.executedMode === "ai"
        ? "AI interpreted your brief; Algorithm ranked the routes."
        : fallback
          ? fallbackCopy(run.fallbackReason)
          : "Planned with Algorithm. No AI usage."}
    </p>
  );
}

export function AIInterpretationDetails({ run }: { run?: AgentRunMetadata }) {
  if (run?.executedMode !== "ai") return null;
  return (
    <details className="planner-ai-details">
      <summary>AI details</summary>
      <div>
        <p>AI matched interests in your brief. Route ranking and travel estimates use the same rules as Algorithm mode.</p>
        <dl>
          {run.modelId ? <><dt>Model</dt><dd>{run.modelId}</dd></> : null}
          {run.modelConfidence !== undefined ? <><dt>Interpretation confidence</dt><dd>{Math.round(run.modelConfidence * 100)}%</dd></> : null}
          {run.usage ? <><dt>AI usage</dt><dd>{run.usage.inputTokens} input tokens · {run.usage.outputTokens} output tokens</dd></> : null}
        </dl>
        {run.assumptions?.map((assumption) => <p key={assumption}>{assumption}</p>)}
      </div>
    </details>
  );
}
