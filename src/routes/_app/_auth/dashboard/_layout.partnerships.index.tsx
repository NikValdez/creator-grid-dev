import AppsPartnerships from "@/components/AppsPartnerships";
import CreatorPartnerships from "@/components/CreatorPartnerships";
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
