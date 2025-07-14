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
  const { creatorId, appId } = useAccount();
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  const navigate = useNavigate();
  const { campaignId } = Route.useSearch();

  useEffect(() => {
    if (
      creatorId &&
      !user?.creatorPartnerships.some((p) => p.status === "active")
    ) {
      navigate({ to: PartnershipsRoute.fullPath });
    }
  }, [user, creatorId]);

  return creatorId ? (
    <CreatorDashboard user={user} />
  ) : appId ? (
    <CampaignsList appId={appId} selectedCampaignId={campaignId} />
  ) : null;
}
