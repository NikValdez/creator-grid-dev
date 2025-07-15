import { Outlet, createFileRoute } from "@tanstack/react-router";

import { Header } from "@/components/ui/header";
import { Navigation } from "./-ui.navigation";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useAccount } from "@/state/useAccount";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_app/_auth/dashboard/_layout")({
  component: DashboardLayout,
});

function DashboardLayout() {
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  const { appId, setAppId } = useAccount();

  useEffect(() => {
    if (appId && !user?.appsList.some((app) => app._id === appId)) {
      setAppId(user?.appsList[0]._id);
    }
  }, [user, appId, setAppId]);

  if (!user) {
    return null;
  }

  return (
    <div className="flex min-h-[100vh] w-full flex-col bg-secondary dark:bg-black">
      <Navigation user={user} />
      <Header user={user} />
      <Outlet />
    </div>
  );
}
