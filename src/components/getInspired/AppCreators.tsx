import { ExternalLink, Eye, Heart, Loader2, Play } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { Button } from "@/components/ui/button";
import { Doc } from "@cvx/_generated/dataModel";
import { VideoEmbed } from "@/components/ui/video-embed";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

const VideoCard = ({ video }: { video: Doc<"contractVideos"> }) => {
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden hover:shadow-lg transition-shadow group">
      <VideoEmbed url={video.url} platform={video.platform} />

      <div className="p-3">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-3">
            {video.views !== undefined && (
              <div className="flex items-center gap-1 text-muted-foreground">
                <Eye className="h-3 w-3" />
                <span className="font-medium">
                  {video.views.toLocaleString()}
                </span>
              </div>
            )}
            {video.likes !== undefined && (
              <div className="flex items-center gap-1 text-muted-foreground">
                <Heart className="h-3 w-3" />
                <span className="font-medium">
                  {video.likes.toLocaleString()}
                </span>
              </div>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-xs p-1 h-auto hover:bg-secondary transition-colors"
            onClick={() => window.open(video.url, "_blank")}
          >
            <ExternalLink className="h-3 w-3" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default function AppCreators({
  campaign,
}: {
  campaign: Doc<"campaigns">;
}) {
  const [sortBy, setSortBy] = useState<string>("newest");
  const [videosToShow, setVideosToShow] = useState(50);

  // Get videos for the app using paginated query
  const { data: videos, isLoading } = useQuery({
    ...convexQuery(api.videos.getVideosForCampaign, {
      campaignId: campaign._id,
    }),
  });

  // Sort videos based on selected criteria
  const sortedVideos = videos
    ? [...videos].sort((a, b) => {
        switch (sortBy) {
          case "most-viewed":
            return (b.views || 0) - (a.views || 0);
          case "most-liked":
            return (b.likes || 0) - (a.likes || 0);
          case "newest":
          default:
            return (
              new Date(b.postDate || 0).getTime() -
              new Date(a.postDate || 0).getTime()
            );
        }
      })
    : [];

  // Slice videos to show only the desired number
  const displayedVideos = sortedVideos.slice(0, videosToShow);
  const hasMoreVideos = sortedVideos.length > videosToShow;

  const loadMoreVideos = () => {
    setVideosToShow((prev) => Math.min(prev + 50, sortedVideos.length));
  };

  if (!campaign) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center space-y-4">
        <div className="flex justify-center">
          <Play className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold text-primary">
          No Active Campaign
        </h3>
        <p className="text-muted-foreground max-w-md mx-auto">
          Please select a campaign to view videos from other creators.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-12">
        <Loader2 className="animate-spin h-8 w-8" />
      </div>
    );
  }

  if (!videos || videos.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center space-y-4">
        <div className="flex justify-center">
          <Play className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold text-primary">No Videos Found</h3>
        <p className="text-muted-foreground max-w-md mx-auto">
          No videos from other creators have been found for this app yet.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="invisible w-0"></div>
        <div className="text-center space-y-2">
          <h2 className="text-xl font-semibold text-primary">Creator Videos</h2>
          <p className="text-muted-foreground">
            Discover content from other creators working with this app
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Sort by:</span>
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest</SelectItem>
              <SelectItem value="most-viewed">Most Viewed</SelectItem>
              <SelectItem value="most-liked">Most Liked</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {displayedVideos.map((video) => (
          <VideoCard key={video._id} video={video} />
        ))}
      </div>

      {hasMoreVideos && (
        <div className="flex justify-center mt-8">
          <Button onClick={loadMoreVideos} variant="outline" className="px-8">
            Load More Videos ({sortedVideos.length - videosToShow} remaining)
          </Button>
        </div>
      )}

      {!hasMoreVideos && sortedVideos.length > 50 && (
        <div className="text-center text-muted-foreground text-sm mt-8">
          Showing all {sortedVideos.length} videos
        </div>
      )}
    </div>
  );
}
