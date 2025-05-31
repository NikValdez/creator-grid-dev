import AppsPartnerships from "@/components/Apps/AppsPartnerships";
import CreatorPartnerships from "@/components/Creators/CreatorPartnerships";
import { createFileRoute } from "@tanstack/react-router";
import { useAccount } from "@/state/useAccount";

export const Route = createFileRoute(
  "/_app/_auth/dashboard/_layout/partnerships/",
)({
  component: Partnerships,
});

export default function Partnerships() {
  const { creatorId, appId } = useAccount();

  return creatorId ? (
    <CreatorPartnerships />
  ) : appId ? (
    <AppsPartnerships />
  ) : null;
}
