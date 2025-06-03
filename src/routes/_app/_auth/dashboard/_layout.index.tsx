import { createFileRoute, useNavigate } from "@tanstack/react-router";

import AppDashboard from "@/components/Apps/AppDashboard";
import CreatorDashboard from "@/components/Creators/CreatorDashboard";
import { Route as PartnershipsRoute } from "./_layout.partnerships.index";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useAccount } from "@/state/useAccount";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_app/_auth/dashboard/_layout/")({
  component: Dashboard,
});

export default function Dashboard() {
  const { creatorId, appId } = useAccount();
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  const navigate = useNavigate();

  useEffect(() => {
    if (creatorId && user?.creatorPartnerships.length === 0) {
      navigate({ to: PartnershipsRoute.fullPath });
    }
  }, [user, creatorId]);

  return creatorId ? <CreatorDashboard /> : appId ? <AppDashboard /> : null;
}
