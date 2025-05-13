import { Outlet, createFileRoute, useNavigate } from "@tanstack/react-router";
import { convexQuery, useConvexAuth } from "@convex-dev/react-query";

import { api } from "@cvx/_generated/api";
import { useAccount } from "@/state/useAccount";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_app/_auth")({
  component: AuthLayout,
});

function AuthLayout() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  const { setCreatorId, setAppId, creatorId, appId } = useAccount();
  const navigate = useNavigate();

  useEffect(() => {
    // Redirect to login page if user is not authenticated.
    if (!isLoading && !isAuthenticated) {
      navigate({ to: "/login" });
    }
  }, [isLoading, isAuthenticated, navigate]);

  // Handle account type setting in a separate useEffect
  useEffect(() => {
    if (!user || creatorId || appId) return; // Skip if user is not logged in we've already set the creatorId or appId

    if (user.creator) {
      console.log("user.creator", user.creator);
      setCreatorId(user.creator._id);
    } else if (user.appsList.length > 0) {
      console.log("user.appsList", user.appsList);
      setAppId(user.appsList[0]._id);
    }
  }, [user, setCreatorId, setAppId]);

  if (isLoading && !isAuthenticated) {
    return null;
  }

  return <Outlet />;
}
