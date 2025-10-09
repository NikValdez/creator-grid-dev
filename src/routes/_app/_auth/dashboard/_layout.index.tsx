import { createFileRoute } from "@tanstack/react-router";

import CampaignsList from "@/components/Apps/Campaigns/CampaignsList";
import CreatorDashboard from "@/components/Creators/Dashboard/CreatorDashboard";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useAccount } from "@/state/useAccount";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

const dashboardSearchSchema = z.object({
  campaignId: z.string().optional(),
  create: z.coerce.boolean().optional(),
});

export const Route = createFileRoute("/_app/_auth/dashboard/_layout/")({
  component: Dashboard,
  validateSearch: dashboardSearchSchema,
});

export default function Dashboard() {
  const { creatorId, appId, contractId } = useAccount();
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));

  const { campaignId: companyDashboardCampaignId, create } = Route.useSearch();

  return creatorId && contractId ? (
    <CreatorDashboard user={user} showCreate={create} />
  ) : appId ? (
    <CampaignsList
      appId={appId}
      selectedCampaignId={companyDashboardCampaignId}
    />
  ) : null;
}
