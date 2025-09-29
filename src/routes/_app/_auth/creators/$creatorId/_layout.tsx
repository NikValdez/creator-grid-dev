import { Navigate, Outlet, createFileRoute } from "@tanstack/react-router";

import { Header } from "@/components/ui/header";
import { Navigation } from "../../dashboard/-ui.navigation";
import { Route as OnboardingNameRoute } from "../../onboarding/_layout.name";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_app/_auth/creators/$creatorId/_layout")(
  {
    component: CreatorLayout,
  },
);

function CreatorLayout() {
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  if (!user) {
    return null;
  }
  if (
    !user.name ||
    !user.placeOfResidence ||
    !user.howDidYouHearAboutUs ||
    !user.creator ||
    !user.appsList
  ) {
    return <Navigate to={OnboardingNameRoute.fullPath} />;
  }
  return (
    <div className="flex min-h-[100vh] w-full flex-col bg-secondary dark:bg-black">
      <Navigation user={user} />
      <Header user={user} />
      <Outlet />
    </div>
  );
}
