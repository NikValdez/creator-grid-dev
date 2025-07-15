import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import AppCreators from "@/components/getInspired/AppCreators";
import CompetitorVideos from "@/components/getInspired/CompetitorVideos";
import FindTrendingContent from "@/components/getInspired/FindTrendingContent";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute(
  "/_app/_auth/dashboard/_layout/getInspired",
)({
  component: GetInspired,
  beforeLoad: () => ({
    title: "Get Inspired",
    headerTitle: "Get Inspired",
    headerDescription: "Discover trending content and connect with creators",
  }),
});

export default function GetInspired() {
  // Check if there are competitor videos to show the tab
  const { data: competitorVideos } = useQuery(
    convexQuery(api.competitors.getCompetitorVideosForCreator, {}),
  );

  const hasCompetitorVideos = competitorVideos && competitorVideos.length > 0;

  return (
    <div className="flex min-h-screen w-full flex-col bg-background p-6">
      <div className="mx-auto w-full max-w-5xl">
        <Tabs defaultValue="trending" className="w-full">
          <TabsList
            className={`grid w-full ${hasCompetitorVideos ? "grid-cols-3" : "grid-cols-2"}`}
          >
            {hasCompetitorVideos && (
              <TabsTrigger value="competitors">
                Similar Apps' Viral Content
              </TabsTrigger>
            )}
            <TabsTrigger value="creators">Other Creators' Videos</TabsTrigger>
            <TabsTrigger value="trending">Find Trending Content</TabsTrigger>
          </TabsList>

          {hasCompetitorVideos && (
            <TabsContent value="competitors" className="mt-8">
              <CompetitorVideos />
            </TabsContent>
          )}

          <TabsContent value="creators" className="mt-8">
            <AppCreators />
          </TabsContent>

          <TabsContent value="trending" className="mt-8">
            <FindTrendingContent />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
