import { createFileRoute, useNavigate } from "@tanstack/react-router";

import CampaignsList from "@/components/Apps/Campaigns/CampaignsList";
import CreatorDashboard from "@/components/Creators/CreatorDashboard";
import { Route as PartnershipsRoute } from "./_layout.partnerships.index";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useAccount } from "@/state/useAccount";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

const dashboardSearchSchema = z.object({
  campaignId: z.string().optional(),
});

export const Route = createFileRoute("/_app/_auth/dashboard/_layout/")({
  component: Dashboard,
  validateSearch: dashboardSearchSchema,
});

export default function Dashboard() {
  const { creatorId, appId, campaignId, setCampaignId } = useAccount();
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  const navigate = useNavigate();

  const { campaignId: companyDashboardCampaignId } = Route.useSearch();

  useEffect(() => {
    if (creatorId && user) {
      if (user.creatorPartnerships.length === 0) {
        navigate({ to: PartnershipsRoute.fullPath });
      } else if (!campaignId && !appId) {
        // Set to the latest campaign if no campaign is selected
        const latestCampaign = user.creatorPartnerships.sort(
          (a, b) => b.campaign._creationTime - a.campaign._creationTime,
        )[0];
        setCampaignId(latestCampaign.campaign._id, creatorId);
      }
    }
  }, [user, creatorId, campaignId]);

  return creatorId && campaignId ? (
    <CreatorDashboard user={user} />
  ) : appId ? (
    <CampaignsList
      appId={appId}
      selectedCampaignId={companyDashboardCampaignId}
    />
  ) : null;
}
