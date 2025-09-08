import {
  Outlet,
  createFileRoute,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { convexQuery, useConvexAuth } from "@convex-dev/react-query";

import { Route as ApplyPartnershipRoute } from "@/routes/_app/_auth/dashboard/_layout.partnerships.apply";
import { DEMO_IDS } from "@/mock/demo";
import { Route as OnboardingNameRoute } from "@/routes/_app/_auth/onboarding/_layout.name";
import { api } from "@cvx/_generated/api";
import { useAccount } from "@/state/useAccount";
import { useEffect } from "react";
import { useMixpanel } from "@/hooks/useMixpanel";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_app/_auth")({
  component: AuthLayout,
});

// No need for complex OAuth parameter handling anymore since we use a public route

function AuthLayout() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  const {
    setContractId,
    setAppId,
    setCreatorId,
    appId,
    contractId,
    pendingCampaignId,
    clearPendingCampaignId,
    demoModeEnabled,
  } = useAccount();
  const { identify } = useMixpanel();
  const navigate = useNavigate();
  const location = useLocation();

  // Handle account type setting first
  useEffect(() => {
    console.log("auth useEffect");
    if (!user) return;

    identify(user.email ?? user._id);
    if (!user.name) {
      navigate({ to: OnboardingNameRoute.fullPath });
      return;
    }
    if (user.creator) {
      if (!contractId && !appId) {
        if (user.creatorPartnerships.length === 0) {
          console.log("auth setting creatorId", user.creator._id);
          setCreatorId(user.creator._id);

          // Don't redirect if user is trying to access specific routes like /grow
          const allowedRoutesWithoutPartnerships = ["/grow"];
          const allowedRoutesPrefixes = ["/dashboard/settings"];
          const currentPath = location.pathname;

          const isAllowedRoute =
            allowedRoutesWithoutPartnerships.includes(currentPath) ||
            allowedRoutesPrefixes.some((prefix) =>
              currentPath.startsWith(prefix),
            );

          if (!isAllowedRoute) {
            if (pendingCampaignId) {
              navigate({
                to: ApplyPartnershipRoute.fullPath,
                search: { selectedCampaignId: pendingCampaignId },
              });
            } else {
              navigate({ to: ApplyPartnershipRoute.fullPath });
            }
            return;
          }
        }

        if (user.creatorPartnerships.length > 0) {
          // Set to the latest campaign
          const latestContract = user.creatorPartnerships.sort(
            (a, b) => b.campaign._creationTime - a.campaign._creationTime,
          )[0];
          console.log("auth setting contractId", latestContract);
          setContractId(latestContract._id);
          setCreatorId(latestContract.creatorId);
        }
      }
    } else if (user.appsList.length > 0 && !appId) {
      // Don't auto-set appId if we're in demo mode and already have a demo appId
      const isDemoApp =
        demoModeEnabled &&
        (appId as unknown as string) === (DEMO_IDS.appId as unknown as string);
      if (!isDemoApp) {
        console.log("auth setting appId", user.appsList);
        setAppId(user.appsList[0]._id);
      }
    }
  }, [
    user,
    setContractId,
    setAppId,
    pendingCampaignId,
    clearPendingCampaignId,
    demoModeEnabled,
    appId,
    location.pathname,
  ]);

  // Handle auth redirect
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate({ to: "/login" });
    }
  }, [isLoading, isAuthenticated, navigate]);

  if (isLoading && !isAuthenticated) {
    return null;
  }

  return <Outlet />;
}
