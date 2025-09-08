import {
  createFileRoute,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";

import { Route as ApplyPartnershipRoute } from "../dashboard/_layout.partnerships.apply";
import CampaignsList from "@/components/Apps/Campaigns/CampaignsList";
import CreatorDashboard from "@/components/Creators/Dashboard/CreatorDashboard";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useAccount } from "@/state/useAccount";
import { useEffect } from "react";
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
  const navigate = useNavigate();
  const location = useLocation();

  const { campaignId: companyDashboardCampaignId, create } = Route.useSearch();

  useEffect(() => {
    if (creatorId && user) {
      if (user.creatorPartnerships.length === 0) {
        // Don't redirect if user is on allowed routes like /grow
        const allowedRoutesWithoutPartnerships = ["/grow"];
        const currentPath = location.pathname;

        if (!allowedRoutesWithoutPartnerships.includes(currentPath)) {
          navigate({ to: ApplyPartnershipRoute.fullPath });
        }
      }
    }
  }, [user, creatorId, location.pathname, navigate]);

  return creatorId && contractId ? (
    <CreatorDashboard user={user} showCreate={create} />
  ) : appId ? (
    <CampaignsList
      appId={appId}
      selectedCampaignId={companyDashboardCampaignId}
    />
  ) : null;
}
