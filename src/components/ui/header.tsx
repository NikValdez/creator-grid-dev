import { useRouteContext, useRouter } from "@tanstack/react-router";

import { User } from "~/types";
import { useAccount } from "@/state/useAccount";

export function Header({ user }: { user: User }) {
  const router = useRouter();
  const { appId } = useAccount();
  const routeContext = useRouteContext({
    from: router.state.matches.slice(-1)[0].id,
  });
  const { campaignId } = useAccount();

  // For the dashboard route, override the header with dynamic content
  const isDashboardRoute = router.state.matches.some(
    (match) => match.routeId === "/_app/_auth/dashboard/_layout/",
  );

  const isPartnershipRoute = router.state.matches.some(
    (match) => match.routeId === "/_app/_auth/dashboard/_layout/partnerships/",
  );

  const currentPartnership = user?.creatorPartnerships.find(
    (partnership) => partnership.campaign._id === campaignId,
  );

  const headerTitle = isDashboardRoute
    ? campaignId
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
      : currentPartnership?.app.name +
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
