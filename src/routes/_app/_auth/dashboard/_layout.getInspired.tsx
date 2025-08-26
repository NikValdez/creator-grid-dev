import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import AppCreators from "@/components/getInspired/AppCreators";
import CompetitorVideos from "@/components/getInspired/CompetitorVideos";
import FindTrendingContent from "@/components/getInspired/FindTrendingContent";
import { Id } from "@cvx/_generated/dataModel";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useAccount } from "@/state/useAccount";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute(
  "/_app/_auth/dashboard/_layout/getInspired",
)({
  component: GetInspired,
  beforeLoad: () => ({
    title: "Content Ideas",
    headerTitle: "Content Ideas",
    headerDescription: "Discover trending content and connect with creators",
  }),
});

export default function GetInspired() {
  const { contractId } = useAccount();
  const navigate = useNavigate();

  const { data: contract, isLoading: isContractLoading } = useQuery({
    ...convexQuery(api.partnerships.getPartnership, {
      partnershipId: contractId as Id<"creatorContracts">,
    }),
    enabled: !!contractId,
  });

  useEffect(() => {
    if (!isContractLoading && contract?.partnership.status !== "active") {
      navigate({ to: "/dashboard" });
    }
  }, [contract, isContractLoading]);

  // Check if there are competitor videos to show the tab
  const { data: hasCompetitorVideos } = useQuery({
    ...convexQuery(api.competitors.getCompetitorVideosForCreator, {
      campaignId: contract?.campaign._id as Id<"campaigns">,
    }),
    enabled: !!contract?.campaign._id,
  });

  console.log("hasCompetitorVideos -", hasCompetitorVideos);

  if (!contract) {
    return null;
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-background p-6">
      <div className="mx-auto w-full max-w-5xl">
        <Tabs
          defaultValue={hasCompetitorVideos ? "competitors" : "creators"}
          className="w-full"
        >
          <TabsList
            className={`grid w-full ${
              hasCompetitorVideos
                ? "grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-0"
                : "grid-cols-1 sm:grid-cols-2 gap-1 sm:gap-0"
            } h-auto sm:h-10 p-1`}
          >
            {hasCompetitorVideos && (
              <TabsTrigger
                value="competitors"
                className="text-xs sm:text-sm px-2 py-2 sm:px-3 sm:py-1.5 text-center"
              >
                <span className="block sm:inline">Similar Apps' </span>
                <span className="block sm:inline sm:ml-1">Viral Content</span>
              </TabsTrigger>
            )}
            <TabsTrigger
              value="creators"
              className="text-xs sm:text-sm px-2 py-2 sm:px-3 sm:py-1.5 text-center"
            >
              <span className="block sm:inline">Other Creators'</span>
              <span className="block sm:inline sm:ml-1">Videos</span>
            </TabsTrigger>
            <TabsTrigger
              value="trending"
              className="text-xs sm:text-sm px-2 py-2 sm:px-3 sm:py-1.5 text-center"
            >
              <span className="block sm:inline">Find Trending</span>
              <span className="block sm:inline sm:ml-1">Content</span>
            </TabsTrigger>
          </TabsList>

          {hasCompetitorVideos && (
            <TabsContent value="competitors" className="mt-8">
              <CompetitorVideos campaign={contract.campaign} />
            </TabsContent>
          )}

          <TabsContent value="creators" className="mt-8">
            <AppCreators campaign={contract.campaign} />
          </TabsContent>

          <TabsContent value="trending" className="mt-8">
            <FindTrendingContent />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
