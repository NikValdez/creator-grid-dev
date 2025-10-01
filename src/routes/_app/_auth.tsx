import {
  Outlet,
  createFileRoute,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { convexQuery, useConvexAuth } from "@convex-dev/react-query";

import { Route as ApplyPartnershipRoute } from "@/routes/_app/_auth/dashboard/_layout.partnerships.apply";
import { DEMO_IDS } from "@/mock/demo";
import { Route as GrowRoute } from "@/routes/_app/_auth/grow";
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
  const { identify, track, setUserProperties } = useMixpanel();
  const navigate = useNavigate();
  const location = useLocation();

  // Handle account type setting first
  useEffect(() => {
    console.log("auth useEffect");
    if (!user) return;

    // Identify user for analytics
    identify(user.email ?? user._id);

    // Track daily login
    const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD format
    const lastLoginDate = localStorage.getItem("lastLoginDate");

    if (lastLoginDate !== today) {
      // Track login event
      track("User Daily Login", {
        user_id: user._id,
        email: user.email,
        login_date: today,
        user_type: user.creator
          ? "creator"
          : user.appsList.length > 0
            ? "founder"
            : "unknown",
        has_social_accounts: !!(
          user.creator &&
          user.creatorSocials &&
          ((user.creatorSocials.instagram &&
            user.creatorSocials.instagram.length > 0) ||
            (user.creatorSocials.youtube &&
              user.creatorSocials.youtube.length > 0) ||
            (user.creatorSocials.tiktok &&
              user.creatorSocials.tiktok.length > 0))
        ),
        connected_platforms:
          user.creator && user.creatorSocials
            ? [
                ...(user.creatorSocials.instagram &&
                user.creatorSocials.instagram.length > 0
                  ? ["instagram"]
                  : []),
                ...(user.creatorSocials.youtube &&
                user.creatorSocials.youtube.length > 0
                  ? ["youtube"]
                  : []),
                ...(user.creatorSocials.tiktok &&
                user.creatorSocials.tiktok.length > 0
                  ? ["tiktok"]
                  : []),
              ]
            : [],
        total_connected_accounts:
          user.creator && user.creatorSocials
            ? (user.creatorSocials.instagram?.length || 0) +
              (user.creatorSocials.youtube?.length || 0) +
              (user.creatorSocials.tiktok?.length || 0)
            : 0,
        partnerships_count: user.creatorPartnerships?.length || 0,
        apps_count: user.appsList?.length || 0,
      });

      // Update user properties with latest info
      setUserProperties({
        user_type: user.creator
          ? "creator"
          : user.appsList.length > 0
            ? "founder"
            : "unknown",
        email: user.email,
        name: user.name,
        has_social_accounts: !!(
          user.creator &&
          user.creatorSocials &&
          ((user.creatorSocials.instagram &&
            user.creatorSocials.instagram.length > 0) ||
            (user.creatorSocials.youtube &&
              user.creatorSocials.youtube.length > 0) ||
            (user.creatorSocials.tiktok &&
              user.creatorSocials.tiktok.length > 0))
        ),
        connected_platforms:
          user.creator && user.creatorSocials
            ? [
                ...(user.creatorSocials.instagram &&
                user.creatorSocials.instagram.length > 0
                  ? ["instagram"]
                  : []),
                ...(user.creatorSocials.youtube &&
                user.creatorSocials.youtube.length > 0
                  ? ["youtube"]
                  : []),
                ...(user.creatorSocials.tiktok &&
                user.creatorSocials.tiktok.length > 0
                  ? ["tiktok"]
                  : []),
              ]
            : [],
        total_connected_accounts:
          user.creator && user.creatorSocials
            ? (user.creatorSocials.instagram?.length || 0) +
              (user.creatorSocials.youtube?.length || 0) +
              (user.creatorSocials.tiktok?.length || 0)
            : 0,
        partnerships_count: user.creatorPartnerships?.length || 0,
        apps_count: user.appsList?.length || 0,
        last_login_date: today,
      });

      // Store the login date
      localStorage.setItem("lastLoginDate", today);
    }
    if (!user.name) {
      navigate({ to: OnboardingNameRoute.fullPath });
      return;
    }
    if (user.creator) {
      if (!user.placeOfResidence || !user.howDidYouHearAboutUs) {
        navigate({ to: OnboardingNameRoute.fullPath });
        return;
      }
      if (!contractId && !appId) {
        if (user.creatorPartnerships.length === 0) {
          console.log("auth setting creatorId", user.creator._id);
          setCreatorId(user.creator._id);

          const allowedRoutesPrefixes = ["/dashboard/settings", "/grow"];
          const currentPath = location.pathname;

          const isAllowedRoute = allowedRoutesPrefixes.some((prefix) =>
            currentPath.startsWith(prefix),
          );

          if (!isAllowedRoute) {
            if (pendingCampaignId) {
              navigate({
                to: ApplyPartnershipRoute.fullPath,
                search: { selectedCampaignId: pendingCampaignId },
              });
            } else {
              console.log("Current Path", currentPath);
              if (currentPath.includes("/dashboard/partnerships/apply")) {
                navigate({ to: ApplyPartnershipRoute.fullPath });
              } else {
                navigate({ to: GrowRoute.fullPath });
              }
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

  // Track social account connections when user data changes
  useEffect(() => {
    if (!user?.creator || !user.creatorSocials) return;

    // Get current connected platforms
    const currentConnectedPlatforms = [
      ...(user.creatorSocials.instagram &&
      user.creatorSocials.instagram.length > 0
        ? ["instagram"]
        : []),
      ...(user.creatorSocials.youtube && user.creatorSocials.youtube.length > 0
        ? ["youtube"]
        : []),
      ...(user.creatorSocials.tiktok && user.creatorSocials.tiktok.length > 0
        ? ["tiktok"]
        : []),
    ];

    const currentTotalAccounts =
      (user.creatorSocials.instagram?.length || 0) +
      (user.creatorSocials.youtube?.length || 0) +
      (user.creatorSocials.tiktok?.length || 0);

    // Check if this is a successful OAuth redirect (has relevant parameters in URL)
    const urlParams = new URLSearchParams(window.location.search);
    const hasOAuthParams = urlParams.has("code") || urlParams.has("state");

    // Get stored previous counts
    const storedPlatforms = localStorage.getItem("connectedPlatforms");
    const storedTotalAccounts = localStorage.getItem("totalConnectedAccounts");

    const previousPlatforms = storedPlatforms
      ? JSON.parse(storedPlatforms)
      : [];
    const previousTotalAccounts = storedTotalAccounts
      ? parseInt(storedTotalAccounts)
      : 0;

    // Check if we have new connections
    const newPlatforms = currentConnectedPlatforms.filter(
      (platform) => !previousPlatforms.includes(platform),
    );
    const accountsIncrease = currentTotalAccounts > previousTotalAccounts;

    if (newPlatforms.length > 0 || (accountsIncrease && hasOAuthParams)) {
      // Track successful connection
      newPlatforms.forEach((platform) => {
        track("Social Account Connected Successfully", {
          platform: platform,
          user_id: user._id,
          creator_id: user.creator?._id,
          timestamp: new Date().toISOString(),
          total_connected_platforms_after: currentConnectedPlatforms.length,
          total_connected_accounts_after: currentTotalAccounts,
          newly_connected_accounts:
            currentTotalAccounts - previousTotalAccounts,
          is_first_social_connection: previousTotalAccounts === 0,
        });
      });

      // If accounts increased but no new platforms (multiple accounts on same platform)
      if (accountsIncrease && newPlatforms.length === 0) {
        track("Additional Social Account Connected", {
          user_id: user._id,
          creator_id: user.creator._id,
          timestamp: new Date().toISOString(),
          total_connected_accounts_after: currentTotalAccounts,
          newly_connected_accounts:
            currentTotalAccounts - previousTotalAccounts,
          connected_platforms: currentConnectedPlatforms,
        });
      }
    }

    // Update stored values
    localStorage.setItem(
      "connectedPlatforms",
      JSON.stringify(currentConnectedPlatforms),
    );
    localStorage.setItem(
      "totalConnectedAccounts",
      currentTotalAccounts.toString(),
    );
  }, [user?.creatorSocials, track, user?._id, user?.creator]);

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
