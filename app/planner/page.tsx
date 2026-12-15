import { PlannerWorkspace } from "@/components/planner/planner-workspace";
import { tripStarters } from "@/lib/data/trip-starters";
import { getCurrentUser } from "@/lib/auth";
import { getAIAvailability } from "@/lib/planner/ai/intent-provider.server";
import {
  getLatestGenerationForUser
} from "@/lib/store/demo-store";
import {
  getLatestGenerationForUserFromDatabase
} from "@/lib/store/persistent-store";

export default async function PlannerPage({ searchParams }: {
  searchParams: Promise<{ start?: string | string[] }>;
}) {
  const { start } = await searchParams;
  const starter = tripStarters.find((idea) => idea.id === start);
  const user = await getCurrentUser();
  const existingGeneration = !user || starter ? null :
    (user.authMode === "supabase"
      ? await getLatestGenerationForUserFromDatabase(user.id)
      : null) ?? getLatestGenerationForUser(user.id);

  const aiAvailability = getAIAvailability(user?.authMode);
  return (
    <PlannerWorkspace
      key={starter?.id ?? "resume"}
      initialGeneration={existingGeneration}
      initialBrief={starter?.brief}
      aiAvailable={aiAvailability.available}
      aiUnavailableReason={aiAvailability.reason}
    />
  );
}
