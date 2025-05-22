import {
  Link,
  Outlet,
  createFileRoute,
  useMatchRoute,
} from "@tanstack/react-router";

import { Route as InvitesSettingsRoute } from "@/routes/_app/_auth/dashboard/_layout.settings.invites";
import { Route as SettingsRoute } from "@/routes/_app/_auth/dashboard/_layout.settings.index";
import { Route as TeamSettingsRoute } from "@/routes/_app/_auth/dashboard/_layout.settings.team";
import { api } from "~/convex/_generated/api";
import { buttonVariants } from "@/components/ui/button-util";
import { cn } from "@/utils/misc";
import { convexQuery } from "@convex-dev/react-query";
import { useAccount } from "@/state/useAccount";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_app/_auth/dashboard/_layout/settings")({
  component: DashboardSettingsLayout,
});

export default function DashboardSettingsLayout() {
  const matchRoute = useMatchRoute();
  const { appId } = useAccount();
  const isSettingsPath = matchRoute({ to: SettingsRoute.fullPath });
  const isTeamPath = matchRoute({ to: TeamSettingsRoute.fullPath });
  const isInvitesPath = matchRoute({ to: InvitesSettingsRoute.fullPath });

  // Only fetch invites if we have an appId
  const { data: pendingInvites } = useQuery(
    convexQuery(api.apps.getAppFounderInvitesForUser, {}),
  );

  const hasPendingInvites = pendingInvites?.some(
    (invite) => invite.status === "pending",
  );

  return (
    <div className="flex h-full w-full px-6 py-8">
      <div className="mx-auto flex h-full w-full max-w-screen-xl gap-12">
        <div className="hidden w-full max-w-64 flex-col gap-0.5 lg:flex">
          <Link
            to={SettingsRoute.fullPath}
            className={cn(
              `${buttonVariants({ variant: "ghost" })} ${isSettingsPath && "bg-primary/5"}`,
              "justify-start rounded-md",
            )}
          >
            <span
              className={cn(
                `text-sm text-primary/80 ${isSettingsPath && "font-medium text-primary"}`,
              )}
            >
              General
            </span>
          </Link>

          {appId && (
            <Link
              to={TeamSettingsRoute.fullPath}
              className={cn(
                `${buttonVariants({ variant: "ghost" })} ${isTeamPath && "bg-primary/5"}`,
                "justify-start rounded-md",
              )}
            >
              <span
                className={cn(
                  `text-sm text-primary/80 ${isTeamPath && "font-medium text-primary"}`,
                )}
              >
                Team
              </span>
            </Link>
          )}

          {appId && hasPendingInvites && (
            <Link
              to={InvitesSettingsRoute.fullPath}
              className={cn(
                `${buttonVariants({ variant: "ghost" })} ${isInvitesPath && "bg-primary/5"}`,
                "justify-start rounded-md",
              )}
            >
              <span
                className={cn(
                  `text-sm text-primary/80 ${isInvitesPath && "font-medium text-primary"}`,
                )}
              >
                Invites
              </span>
            </Link>
          )}
        </div>

        <Outlet />
      </div>
    </div>
  );
}
