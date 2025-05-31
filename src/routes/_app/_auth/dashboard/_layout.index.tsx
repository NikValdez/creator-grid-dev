import AppDashboard from "@/components/Apps/AppDashboard";
import CreatorDashboard from "@/components/Creators/CreatorDashboard";
import { createFileRoute } from "@tanstack/react-router";
import { useAccount } from "@/state/useAccount";

export const Route = createFileRoute("/_app/_auth/dashboard/_layout/")({
  component: Dashboard,
});

export default function Dashboard() {
  const { creatorId, appId } = useAccount();

  return creatorId ? <CreatorDashboard /> : appId ? <AppDashboard /> : null;
}
