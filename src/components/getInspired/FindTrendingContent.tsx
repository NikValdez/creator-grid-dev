import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import TrendingCreators from "./TrendingCreators";
import TrendingVideos from "./TrendingVideos";
import { useState } from "react";

export default function FindTrendingContent() {
  const [activeTab, setActiveTab] = useState("videos");

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold text-primary">
          Discover Trending Content
        </h1>
        <p className="text-lg text-muted-foreground">
          Find viral videos and creators to inspire your next campaign
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="videos">Videos</TabsTrigger>
          <TabsTrigger value="creators">Creators</TabsTrigger>
        </TabsList>

        <TabsContent value="videos" className="mt-6">
          <TrendingVideos />
        </TabsContent>

        <TabsContent value="creators" className="mt-6">
          <TrendingCreators />
        </TabsContent>
      </Tabs>
    </div>
  );
}
