import { useRouteContext, useRouter } from "@tanstack/react-router";

import { User } from "~/types";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { formatCurrency } from "@/utils/format";
import { useAccount } from "@/state/useAccount";
import { useQuery } from "@tanstack/react-query";

export function Header({ user }: { user: User }) {
  const router = useRouter();
  const { appId } = useAccount();
  const routeContext = useRouteContext({
    from: router.state.matches.slice(-1)[0].id,
  });
  const { contractId } = useAccount();

  // For the dashboard route, override the header with dynamic content
  const isDashboardRoute = router.state.matches.some(
    (match) => match.routeId === "/_app/_auth/dashboard/_layout/",
  );

  const isPartnershipRoute = router.state.matches.some(
    (match) => match.routeId === "/_app/_auth/dashboard/_layout/partnerships/",
  );

  const currentPartnership = user?.creatorPartnerships.find(
    (partnership) => partnership._id === contractId,
  );

  // Fetch dashboard data for budget remaining (only for creator dashboard)
  const { data: dashboardData } = useQuery({
    ...convexQuery(api.dashboard.getCreatorDashboard, { contractId }),
    enabled: !!contractId && !appId && isDashboardRoute,
  });

  const headerTitle = isDashboardRoute
    ? contractId
      ? currentPartnership?.campaign.name
      : "Campaign Name"
    : isPartnershipRoute
      ? appId
        ? "Creator Partnerships"
        : "Discover Partnerships"
      : routeContext?.headerTitle;

  const headerDescription = isDashboardRoute
    ? appId
      ? ""
      : (() => {
          const parts = [];

          // Add budget remaining if available
          if (
            dashboardData?.remainingBudget !== undefined &&
            dashboardData?.campaign?.prizePool
          ) {
            parts.push(
              `${formatCurrency(dashboardData.remainingBudget)} budget remaining`,
            );
          }

          // Add CPM as X,XXX per 1M views
          const cpmRate = currentPartnership?.cpmRate?.rate;
          if (cpmRate) {
            // CPM is per 1000 views, so multiply by 1000 to get per 1M views
            const perMillionViews = cpmRate * 1000;
            parts.push(`${formatCurrency(perMillionViews)} per 1M views`);
          }

          // If we have info to show, return it; otherwise show date range
          if (parts.length > 0) {
            return parts.join(" | ");
          }

          // Fallback to original date range display
          return (
            currentPartnership?.app.name +
            " | " +
            new Date(currentPartnership?.startDate ?? "").toLocaleDateString(
              "en-US",
              {
                month: "short",
                day: "numeric",
                year: "numeric",
              },
            ) +
            " - " +
            new Date(currentPartnership?.endDate ?? "").toLocaleDateString(
              "en-US",
              {
                month: "short",
                day: "numeric",
                year: "numeric",
              },
            )
          );
        })()
    : isPartnershipRoute
      ? appId
        ? "Manage your new & existing creators."
        : "Find & manage your next app partnership."
      : routeContext?.headerDescription;

  return headerTitle && headerDescription ? (
    <header className="z-10 flex w-full flex-col border-b border-border bg-card px-6">
      <div className="mx-auto flex w-full max-w-screen-xl items-center justify-between py-12">
        <div className="flex flex-col items-start gap-2">
          <h1 className="text-3xl font-medium text-primary/80">
            {headerTitle}
          </h1>
          <p className="text-base font-normal text-primary/60">
            {headerDescription}
          </p>
        </div>
      </div>
    </header>
  ) : null;
}
