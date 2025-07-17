import { ExternalLink, Loader2, Play } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Doc } from "@cvx/_generated/dataModel";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";

const formatNumber = (num: number) => {
  if (num >= 1000000) {
    return `${(num / 1000000).toFixed(1)}M`;
  } else if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}K`;
  }
  return num.toString();
};

const VideoEmbed = ({ url }: { url: string }) => {
  const [embedUrl, setEmbedUrl] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    const generateEmbedUrl = () => {
      try {
        if (url.includes("tiktok.com")) {
          // For TikTok, extract video ID and create embed URL
          const videoId = url.split("/video/")[1]?.split("?")[0];
          if (videoId) {
            setEmbedUrl(`https://www.tiktok.com/embed/v2/${videoId}`);
          } else {
            setError("Could not extract TikTok video ID");
          }
        } else if (url.includes("instagram.com")) {
          // For Instagram, we'll show a placeholder with link
          setError("Instagram embeds not supported");
        } else if (url.includes("youtube.com") || url.includes("youtu.be")) {
          // For YouTube, extract video ID and create embed URL
          let videoId = "";
          if (url.includes("youtu.be")) {
            videoId = url.split("youtu.be/")[1]?.split("?")[0];
          } else if (url.includes("youtube.com")) {
            videoId = url.split("v=")[1]?.split("&")[0];
          }

          if (videoId) {
            setEmbedUrl(`https://www.youtube.com/embed/${videoId}`);
          } else {
            setError("Could not extract YouTube video ID");
          }
        } else {
          setError("Unsupported platform");
        }
      } catch (err) {
        setError("Error generating embed URL");
      } finally {
        setIsLoading(false);
      }
    };

    generateEmbedUrl();
  }, [url]);

  if (isLoading) {
    return (
      <div className="aspect-[9/16] bg-secondary/20 flex items-center justify-center">
        <Loader2 className="animate-spin h-6 w-6" />
      </div>
    );
  }

  if (error || !embedUrl) {
    return (
      <div
        className="aspect-[9/16] bg-gradient-to-br from-primary/10 to-secondary/20 flex items-center justify-center relative cursor-pointer group"
        onClick={() => window.open(url, "_blank")}
      >
        <Play className="h-8 w-8 text-primary/60 group-hover:text-primary transition-colors" />
        <div className="absolute top-2 right-2 bg-black/70 text-white text-xs px-2 py-1 rounded">
          {url.includes("tiktok")
            ? "TIKTOK"
            : url.includes("instagram")
              ? "INSTAGRAM"
              : "VIDEO"}
        </div>
        <div className="absolute bottom-2 left-2 text-xs text-white bg-black/70 px-2 py-1 rounded">
          Click to view
        </div>
      </div>
    );
  }

  return (
    <div className="aspect-[9/16] relative">
      <iframe
        src={embedUrl}
        width="100%"
        height="100%"
        frameBorder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        className="rounded-t-lg"
        loading="lazy"
        scrolling="no"
        style={{
          overflow: "hidden",
          scrollbarWidth: "none",
          msOverflowStyle: "none",
        }}
      />
    </div>
  );
};

const VideoCard = ({ video }: { video: Doc<"appCompetitorVideos"> }) => {
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden hover:shadow-lg transition-shadow group mb-4">
      <VideoEmbed url={video.videoUrl} />

      <div className="p-3 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground">Competitor Video</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-xs p-1 h-auto hover:bg-secondary transition-colors"
            onClick={() => window.open(video.videoUrl, "_blank")}
          >
            <ExternalLink className="h-3 w-3" />
          </Button>
        </div>

        {video.title && (
          <p className="text-sm text-foreground line-clamp-2 leading-relaxed">
            {video.title}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {video.likes !== undefined && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground bg-secondary/50 px-2 py-1 rounded">
              <span>❤️</span>
              <span>{formatNumber(video.likes)}</span>
            </div>
          )}
          {video.comments !== undefined && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground bg-secondary/50 px-2 py-1 rounded">
              <span>💬</span>
              <span>{formatNumber(video.comments)}</span>
            </div>
          )}
          {video.shares !== undefined && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground bg-secondary/50 px-2 py-1 rounded">
              <span>📤</span>
              <span>{formatNumber(video.shares)}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default function CompetitorVideos({
  campaign,
}: {
  campaign: Doc<"campaigns">;
}) {
  // Get competitor videos for the campaign
  const { data: competitorVideos, isLoading: isVideosLoading } = useQuery({
    ...convexQuery(api.competitors.getCompetitorVideos, {
      appId: campaign?.appId,
      campaignId: campaign._id,
    }),
    enabled: !!campaign?._id && !!campaign?.appId,
  });

  const isLoading = isVideosLoading;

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
          Please select a campaign to view competitor videos.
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

  if (!competitorVideos || competitorVideos.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center space-y-4">
        <div className="flex justify-center">
          <Play className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold text-primary">
          No Competitor Videos
        </h3>
        <p className="text-muted-foreground max-w-md mx-auto">
          No competitor videos have been added to this campaign yet. Your app
          founders can add competitor videos to help inspire your content
          creation.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <h2 className="text-xl font-semibold text-primary">
          Similar apps’ viral content
        </h2>
      </div>

      <div className="columns-1 md:columns-2 lg:columns-3 gap-6">
        {competitorVideos.map((video) => (
          <div key={video._id} className="break-inside-avoid">
            <VideoCard video={video} />
          </div>
        ))}
      </div>
    </div>
  );
}
