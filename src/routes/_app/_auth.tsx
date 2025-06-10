import { Outlet, createFileRoute, useNavigate } from "@tanstack/react-router";
import { convexQuery, useConvexAuth } from "@convex-dev/react-query";

import { api } from "@cvx/_generated/api";
import { useAccount } from "@/state/useAccount";
import { useEffect } from "react";
import { useMixpanel } from "@/hooks/useMixpanel";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_app/_auth")({
  component: AuthLayout,
});

function AuthLayout() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  const { setCreatorId, setAppId, creatorId, appId } = useAccount();
  const { identify } = useMixpanel();
  const navigate = useNavigate();

  // Handle account type setting first
  useEffect(() => {
    if (!user || appId) return;

    identify(user.email ?? user._id);
    if (user.creator) {
      if (user.creator._id === creatorId) return;
      console.log("auth setting creatorId", user.creator);
      setCreatorId(user.creator._id);
    } else if (user.appsList.length > 0) {
      console.log("auth setting appId", user.appsList);
      setAppId(user.appsList[0]._id);
    }
  }, [user, setCreatorId, setAppId]);

  // Then handle auth redirect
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
