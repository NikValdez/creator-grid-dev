import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Doc, Id } from "@cvx/_generated/dataModel";
import { ExternalLink, Eye, Heart, Loader2, Play } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { usePaginatedQuery } from "convex/react";
import { useQuery } from "@tanstack/react-query";

interface AppPartnership {
  _id: Id<"creatorContracts">;
  appId: Id<"apps">;
  app?: {
    _id: Id<"apps">;
    name: string;
    description?: string;
    logo?: string;
  };
}

const VideoEmbed = ({ url, platform }: { url: string; platform?: string }) => {
  const [embedUrl, setEmbedUrl] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    const generateEmbedUrl = () => {
      try {
        if (
          platform?.toLowerCase() === "tiktok" ||
          url.includes("tiktok.com")
        ) {
          // For TikTok, we'll use the oEmbed approach
          // TikTok embed URLs follow this pattern
          const videoId = url.split("/video/")[1]?.split("?")[0];
          if (videoId) {
            setEmbedUrl(`https://www.tiktok.com/embed/v2/${videoId}`);
          } else {
            setError("Could not extract TikTok video ID");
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
  }, [url, platform]);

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
          {platform?.toUpperCase() || "VIDEO"}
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

const VideoCard = ({ video }: { video: Doc<"contractVideos"> }) => {
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden hover:shadow-lg transition-shadow group mb-4">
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

const AppVideosSection = ({ app }: { app: AppPartnership["app"] }) => {
  const {
    results: videos,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.videos.getVideosForApp,
    app ? { appId: app._id } : { appId: "" as Id<"apps"> },
    { initialNumItems: 12 },
  );

  if (!app) return null;

  return (
    <div className="space-y-6">
      {status === "LoadingFirstPage" ? (
        <div className="flex justify-center py-8">
          <Loader2 className="animate-spin h-6 w-6" />
        </div>
      ) : videos && videos.length > 0 ? (
        <>
          <div className="columns-1 md:columns-2 lg:columns-3 gap-6">
            {videos.map((video) => (
              <div key={video._id} className="break-inside-avoid">
                <VideoCard video={video} />
              </div>
            ))}
          </div>

          {status === "CanLoadMore" && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => loadMore(12)}>
                Load More
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-8">
          <p className="text-muted-foreground">
            No TikTok videos found for this app
          </p>
        </div>
      )}
    </div>
  );
};

export default function AppCreators() {
  const { data: partnerships, isLoading } = useQuery(
    convexQuery(api.partnerships.getPartnershipsForCreator, {}),
  );

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-12">
        <Loader2 className="animate-spin h-8 w-8" />
      </div>
    );
  }

  if (!partnerships || partnerships.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center space-y-4">
        <div className="flex justify-center">
          <Play className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold text-primary">
          No Active Partnerships
        </h3>
        <p className="text-muted-foreground max-w-md mx-auto">
          You don't have any active partnerships yet. Once you start working
          with apps, you'll be able to see content from other creators working
          with the same apps here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <p className="text-muted-foreground">
          Discover content from other creators working with the same apps as you
        </p>
      </div>

      <Accordion type="multiple" className="space-y-4">
        {partnerships.map((partnership) => (
          <AccordionItem
            key={partnership._id}
            value={partnership._id}
            className="border border-border rounded-lg bg-card"
          >
            <AccordionTrigger className="px-6 py-4 hover:no-underline">
              <div className="flex items-center gap-3 text-left">
                {partnership.app?.logo && (
                  <img
                    src={partnership.app.logo}
                    alt={partnership.app.name}
                    className="h-6 w-6 rounded object-cover"
                  />
                )}
                <div>
                  <h3 className="font-semibold text-primary">
                    {partnership.app?.name || "Unknown App"}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Videos from all creators
                  </p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent className="px-6 pb-6">
              {partnership.app && <AppVideosSection app={partnership.app} />}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
