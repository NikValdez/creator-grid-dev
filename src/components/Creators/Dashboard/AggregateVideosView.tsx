import {
  ExternalLink,
  Eye,
  Heart,
  Loader2,
  Play,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Doc } from "@cvx/_generated/dataModel";
import { VideoEmbed } from "@/components/ui/video-embed";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

const formatNumber = (num: number) => {
  if (num >= 1000000) {
    return `${(num / 1000000).toFixed(1)}M`;
  } else if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}K`;
  }
  return num.toString();
};

const VideoEmbedSimple = ({ url }: { url: string }) => {
  const [embedUrl, setEmbedUrl] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    const generateEmbedUrl = () => {
      try {
        if (url.includes("tiktok.com")) {
          const videoId = url.split("/video/")[1]?.split("?")[0];
          if (videoId) {
            setEmbedUrl(`https://www.tiktok.com/embed/v2/${videoId}`);
          } else {
            setError("Could not extract TikTok video ID");
          }
        } else if (url.includes("instagram.com")) {
          setError("Instagram embeds not supported");
        } else if (url.includes("youtube.com") || url.includes("youtu.be")) {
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
      <div className="aspect-[9/16] bg-secondary/20 flex items-center justify-center rounded-t-lg">
        <Loader2 className="animate-spin h-6 w-6" />
      </div>
    );
  }

  if (error || !embedUrl) {
    return (
      <div
        className="aspect-[9/16] bg-gradient-to-br from-primary/10 to-secondary/20 flex items-center justify-center relative cursor-pointer group rounded-t-lg"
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

const CompetitorVideoCard = ({
  video,
}: {
  video: Doc<"appCompetitorVideos">;
}) => {
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden hover:shadow-lg transition-shadow group">
      <VideoEmbedSimple url={video.videoUrl} />

      <div className="p-3 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground bg-purple-500/10 text-purple-600 dark:text-purple-400 px-2 py-1 rounded-md font-medium">
              Competitor
            </span>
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

const CreatorVideoCard = ({ video }: { video: Doc<"contractVideos"> }) => {
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden hover:shadow-lg transition-shadow group">
      <VideoEmbed url={video.url} platform={video.platform} />

      <div className="p-3 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground bg-blue-500/10 text-blue-600 dark:text-blue-400 px-2 py-1 rounded-md font-medium">
              Creator
            </span>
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

        <div className="flex flex-wrap gap-2">
          {video.views !== undefined && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground bg-secondary/50 px-2 py-1 rounded">
              <Eye className="h-3 w-3" />
              <span>{formatNumber(video.views)}</span>
            </div>
          )}
          {video.likes !== undefined && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground bg-secondary/50 px-2 py-1 rounded">
              <Heart className="h-3 w-3" />
              <span>{formatNumber(video.likes)}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface AggregateVideosViewProps {
  campaign: Doc<"campaigns">;
}

export default function AggregateVideosView({
  campaign,
}: AggregateVideosViewProps) {
  const navigate = useNavigate();
  const [displayLimit] = useState(6);

  // Get competitor videos
  const { data: competitorVideos, isLoading: isCompetitorLoading } = useQuery({
    ...convexQuery(api.competitors.getCompetitorVideos, {
      appId: campaign?.appId,
      campaignId: campaign._id,
    }),
    enabled: !!campaign?._id && !!campaign?.appId,
  });

  // Get creator videos
  const { data: creatorVideos, isLoading: isCreatorLoading } = useQuery({
    ...convexQuery(api.videos.getVideosForCampaign, {
      campaignId: campaign._id,
    }),
    enabled: !!campaign?._id,
  });

  const isLoading = isCompetitorLoading || isCreatorLoading;

  // Combine and shuffle videos
  const allVideos = [
    ...(competitorVideos || []).map((v) => ({
      type: "competitor" as const,
      data: v,
    })),
    ...(creatorVideos || []).map((v) => ({
      type: "creator" as const,
      data: v,
    })),
  ];

  // Sort by most recent or shuffle randomly
  const displayedVideos = allVideos.slice(0, displayLimit);

  if (isLoading) {
    return (
      <div className="w-full py-12">
        <div className="flex flex-col items-center justify-center gap-4">
          <Loader2 className="animate-spin h-8 w-8 text-primary" />
          <p className="text-muted-foreground">Loading inspiration videos...</p>
        </div>
      </div>
    );
  }

  if (allVideos.length === 0) {
    return (
      <div className="w-full">
        <div className="rounded-xl border border-border bg-card p-8 text-center space-y-4">
          <div className="flex justify-center">
            <Sparkles className="h-12 w-12 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold text-primary">
            Get Inspired by Content
          </h3>
          <p className="text-muted-foreground max-w-md mx-auto">
            Once competitor videos and creator content are available, they'll
            appear here to inspire your next creation.
          </p>
          <Button
            variant="outline"
            onClick={() => navigate({ to: "/dashboard/getInspired" })}
            className="mt-4"
          >
            Explore Content Ideas
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <div className="flex items-center justify-center">
        <div className="relative bottom-6">
          <h2 className="text-2xl font-semibold text-primary flex items-center gap-2 justify-center">
            <Sparkles className="h-6 w-6" />
            Get Inspired
          </h2>
          <p className="text-muted-foreground mt-1">
            Check out viral content from competitors and other creators
          </p>
        </div>
      </div>

      <div className="columns-1 md:columns-2 lg:columns-3 gap-6">
        {displayedVideos.map((video, index) => (
          <div key={index} className="break-inside-avoid mb-6">
            {video.type === "competitor" ? (
              <CompetitorVideoCard video={video.data} />
            ) : (
              <CreatorVideoCard video={video.data} />
            )}
          </div>
        ))}
      </div>

      {allVideos.length > displayLimit && (
        <div className="flex justify-center pt-4">
          <Button
            variant="default"
            onClick={() => navigate({ to: "/dashboard/getInspired" })}
            className="gap-2"
          >
            <Sparkles className="h-4 w-4" />
            See {allVideos.length - displayLimit} More Videos
          </Button>
        </div>
      )}
    </div>
  );
}
