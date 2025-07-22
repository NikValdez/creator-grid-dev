import { ExternalLink, Loader2, Play, Target } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "../ui/sheet";
import { useEffect, useRef, useState } from "react";

import { Button } from "../ui/button";
import { api } from "@cvx/_generated/api";
import { useAccount } from "@/state/useAccount";
import { useQuery } from "convex/react";

interface Video {
  title: string;
  url: string;
  views: number;
  likes: number;
  platform: string;
  postDate: number;
}

interface CreatorStats {
  creatorId: string;
  name: string;
  avatarUrl: string;
  totalViews: number;
  totalLikes: number;
  totalVideos: number;
  videos: Video[];
}

const VideoEmbed = ({ url, platform }: { url: string; platform: string }) => {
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
          const videoId = url.split("/video/")[1]?.split("?")[0];
          if (videoId) {
            setEmbedUrl(`https://www.tiktok.com/embed/v2/${videoId}`);
          } else {
            setError("Could not extract TikTok video ID");
          }
        } else if (
          platform?.toLowerCase() === "instagram" ||
          url.includes("instagram.com")
        ) {
          setError("Instagram embeds coming soon");
        } else if (
          platform?.toLowerCase() === "youtube" ||
          url.includes("youtube.com") ||
          url.includes("youtu.be")
        ) {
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
  }, [url, platform]);

  if (isLoading) {
    return (
      <div className="aspect-[9/16] bg-secondary/20 flex items-center justify-center rounded-lg">
        <Loader2 className="animate-spin h-6 w-6" />
      </div>
    );
  }

  if (error || !embedUrl) {
    const isInstagram =
      platform?.toLowerCase() === "instagram" || url.includes("instagram.com");

    return (
      <div
        className="aspect-[9/16] bg-gradient-to-br from-primary/10 to-secondary/20 flex flex-col items-center justify-center relative cursor-pointer group rounded-lg border border-border"
        onClick={() => window.open(url, "_blank")}
      >
        <div className="flex flex-col items-center gap-3">
          {isInstagram ? (
            <>
              <div className="w-12 h-12 bg-gradient-to-r from-purple-500 via-pink-500 to-orange-500 rounded-xl flex items-center justify-center">
                <span className="text-white font-bold text-lg">IG</span>
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-primary">
                  Instagram Video
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Videos coming soon!
                </p>
              </div>
            </>
          ) : (
            <>
              <Play className="h-8 w-8 text-primary/60 group-hover:text-primary transition-colors" />
              <div className="text-center">
                <p className="text-sm font-medium text-primary">
                  {platform?.toUpperCase() || "VIDEO"}
                </p>
              </div>
            </>
          )}
        </div>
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
    <div className="aspect-[9/16] relative rounded-lg overflow-hidden">
      <iframe
        src={embedUrl}
        width="100%"
        height="100%"
        frameBorder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        className="rounded-lg"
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

const getRankingColor = (rank: number) => {
  if (rank === 1) return "text-yellow-600 font-bold";
  if (rank === 2) return "text-gray-400 font-bold";
  if (rank === 3) return "text-amber-600 font-bold";
  return "text-primary/60";
};

const getRankingEmoji = (rank: number) => {
  if (rank === 1) return "🥇";
  if (rank === 2) return "🥈";
  if (rank === 3) return "🥉";
  return `#${rank}`;
};

export function CreatorLeaderboard() {
  const [selectedCreator, setSelectedCreator] = useState<CreatorStats | null>(
    null,
  );
  const { contractId } = useAccount();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const leaderboardData = useQuery(api.videos.getLeaderboardData, {
    contractId: contractId,
  });
  const { creatorId } = useAccount();
  const currentUserRef = useRef<HTMLDivElement>(null);

  const handleCreatorClick = (creator: CreatorStats) => {
    setSelectedCreator(creator);
    setIsSheetOpen(true);
  };

  const scrollToCurrentUser = () => {
    if (currentUserRef.current) {
      currentUserRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  };

  // Find current user's position in leaderboard
  const currentUserPosition = leaderboardData?.findIndex(
    (creator) => creator.creatorId === creatorId,
  );
  const isCurrentUserOnLeaderboard =
    currentUserPosition !== undefined && currentUserPosition >= 0;

  if (!leaderboardData || !contractId) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <>
      <div className="flex w-full flex-col gap-4 p-6">
        {/* Header with Jump to Me button */}
        <div className="flex items-center justify-between">
          <div className="invisible w-0"></div>
          {creatorId && (
            <div>
              {isCurrentUserOnLeaderboard ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={scrollToCurrentUser}
                  className="flex items-center gap-2"
                >
                  <Target className="h-4 w-4" />
                  Jump to Me (#{(currentUserPosition ?? 0) + 1})
                </Button>
              ) : (
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">
                    Post 1 video to get on the leaderboard!
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4">
          {leaderboardData.map((creator, index) => {
            const rank = index + 1;
            const isCurrentUser = creator.creatorId === creatorId;

            return (
              <div
                key={creator.creatorId}
                ref={isCurrentUser ? currentUserRef : null}
                className={`flex cursor-pointer items-center justify-between rounded-lg border p-4 transition-colors ${
                  isCurrentUser
                    ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                    : "border-border bg-card hover:bg-secondary/50"
                }`}
                onClick={() => handleCreatorClick(creator)}
              >
                <div className="flex items-center gap-4">
                  <div
                    className={`text-2xl font-bold min-w-[60px] ${getRankingColor(rank)}`}
                  >
                    {getRankingEmoji(rank)}
                  </div>
                  <img
                    src={creator.avatarUrl}
                    alt={creator.name}
                    className="h-12 w-12 rounded-full object-cover"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-medium text-primary">
                        {creator.name}
                      </h3>
                      {isCurrentUser && (
                        <span className="text-xs bg-primary text-primary-foreground px-2 py-1 rounded-full font-medium">
                          You
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-primary/60">
                      {creator.totalVideos} videos
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-medium text-primary">
                    {new Intl.NumberFormat().format(creator.totalViews)} views
                  </p>
                  <p className="text-sm text-primary/60">
                    {new Intl.NumberFormat().format(creator.totalLikes)} likes
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
        <SheetContent className="w-[400px] sm:w-[500px] p-0">
          {selectedCreator && (
            <>
              <SheetHeader className="p-6 border-b border-border">
                <div className="flex items-center gap-4">
                  <img
                    src={selectedCreator.avatarUrl}
                    alt={selectedCreator.name}
                    className="h-12 w-12 rounded-full object-cover"
                  />
                  <div className="flex-1">
                    <SheetTitle className="text-xl font-semibold text-primary">
                      {selectedCreator.name}
                    </SheetTitle>
                    <div className="flex gap-4 mt-2 text-sm text-primary/60">
                      <span>{selectedCreator.totalVideos} videos</span>
                      <span>
                        {new Intl.NumberFormat().format(
                          selectedCreator.totalViews,
                        )}{" "}
                        total views
                      </span>
                    </div>
                  </div>
                </div>
              </SheetHeader>

              <div className="p-6 space-y-6 overflow-y-auto max-h-[calc(100vh-120px)]">
                {selectedCreator.videos.map((video: Video, index: number) => (
                  <div key={index} className="space-y-3">
                    <VideoEmbed url={video.url} platform={video.platform} />

                    <div className="space-y-2">
                      <h3 className="font-medium text-primary line-clamp-2">
                        {video.title || "Untitled Video"}
                      </h3>

                      <div className="flex items-center justify-between text-sm text-primary/60">
                        <span>
                          {new Intl.NumberFormat().format(video.views)} views
                        </span>
                        <span>
                          {new Intl.NumberFormat().format(video.likes)} likes
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-primary/40">
                        <span className="capitalize">{video.platform}</span>
                        <span>
                          {new Date(video.postDate).toLocaleDateString()}
                        </span>
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => window.open(video.url, "_blank")}
                      >
                        <ExternalLink className="h-4 w-4 mr-2" />
                        View Original
                      </Button>
                    </div>

                    {index < selectedCreator.videos.length - 1 && (
                      <hr className="border-border" />
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
