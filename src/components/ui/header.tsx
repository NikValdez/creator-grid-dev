import { useRouteContext, useRouter } from "@tanstack/react-router";

import { useAccount } from "@/state/useAccount";

export function Header() {
  const router = useRouter();
  const { appId } = useAccount();
  const routeContext = useRouteContext({
    from: router.state.matches.slice(-1)[0].id,
  });

  // For the dashboard route, override the header with dynamic content
  const isDashboardRoute = router.state.matches.some(
    (match) => match.routeId === "/_app/_auth/dashboard/_layout/",
  );

  console.log(router.state.matches);

  const isPartnershipRoute = router.state.matches.some(
    (match) => match.routeId === "/_app/_auth/dashboard/_layout/partnerships/",
  );

  const headerTitle = isDashboardRoute
    ? appId
      ? "App Dashboard"
      : "Creator Dashboard"
    : isPartnershipRoute
      ? appId
        ? "Creator Partnerships"
        : "Discover Partnerships"
      : routeContext?.headerTitle;

  const headerDescription = isDashboardRoute
    ? appId
      ? "Track app performance and manage creators."
      : "Manage your content and track earnings."
    : isPartnershipRoute
      ? appId
        ? "Manage your new & existing creators."
        : "Find & manage your next app partnership."
      : routeContext?.headerDescription;

  return (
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
  );
}
