import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import AppCreators from "@/components/getInspired/AppCreators";
import FindTrendingContent from "@/components/getInspired/FindTrendingContent";
import { createFileRoute } from "@tanstack/react-router";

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
  return (
    <div className="flex min-h-screen w-full flex-col bg-background p-6">
      <div className="mx-auto w-full max-w-5xl">
        <Tabs defaultValue="trending" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="trending">Find Trending Content</TabsTrigger>
            <TabsTrigger value="creators">Creators Like You</TabsTrigger>
          </TabsList>

          <TabsContent value="trending" className="mt-8">
            <FindTrendingContent />
          </TabsContent>

          <TabsContent value="creators" className="mt-8">
            <AppCreators />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
