import {
  BarChart3,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  Minus,
  RefreshCw,
  Share,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAction, useQuery } from "convex/react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Id } from "~/convex/_generated/dataModel";
import { api } from "~/convex/_generated/api";
import { useToast } from "@/components/ui/use-toast";

interface Hook {
  _id: string;
  hookText: string;
  hookCategory: string;
  hookReasoning: string;
  originalDirection?: string;
  likedAt: number;
  isFilmed?: boolean;
  videoUrl?: string;
  videoAddedAt?: number;
}

interface VideoAnalytics {
  _id: Id<"exp__hookVideoAnalytics">;
  hookId: Id<"exp__likedHooks">;
  creatorId: Id<"exp__creatorProfile">;
  videoUrl: string;
  platform: string;
  title?: string;
  postDate?: number;
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  bookmarks?: number;
  lastUpdated?: number;
  analyticsHistory?: Array<{
    date: number;
    views?: number;
    likes?: number;
    comments?: number;
    shares?: number;
    bookmarks?: number;
  }>;
}

interface HookAnalyticsProps {
  hook: Hook;
  creatorProfileId: Id<"exp__creatorProfile">;
  onBack: () => void;
}

export const HookAnalytics = ({
  hook,
  creatorProfileId,
  onBack,
}: HookAnalyticsProps) => {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { toast } = useToast();

  const analytics = useQuery(
    api.exp__creatorInsights.exp__getHookVideoAnalytics,
    {
      hookId: hook._id as Id<"exp__likedHooks">,
    },
  );

  const fetchVideoAnalytics = useAction(
    api.exp__creatorInsights.exp__fetchVideoAnalytics,
  );

  // Auto-fetch analytics on mount if we have a video URL but no analytics
  useEffect(() => {
    if (hook.videoUrl && !analytics && !isRefreshing) {
      handleRefreshAnalytics();
    }
  }, [hook.videoUrl, analytics]);

  const handleRefreshAnalytics = async () => {
    if (!hook.videoUrl) return;

    setIsRefreshing(true);
    try {
      await fetchVideoAnalytics({
        hookId: hook._id as Id<"exp__likedHooks">,
        videoUrl: hook.videoUrl,
      });

      toast({
        title: "Analytics Updated",
        description: "Video analytics have been refreshed successfully.",
      });
    } catch (error) {
      console.error("Error refreshing analytics:", error);
      toast({
        title: "Refresh Failed",
        description: "Failed to refresh analytics. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const formatNumber = (num?: number) => {
    if (!num) return "0";
    if (num >= 1000000) {
      return `${(num / 1000000).toFixed(1)}M`;
    }
    if (num >= 1000) {
      return `${(num / 1000).toFixed(1)}K`;
    }
    return num.toString();
  };

  const formatDate = (timestamp?: number) => {
    if (!timestamp) return "Unknown";
    return new Date(timestamp).toLocaleDateString();
  };

  const getPlatformIcon = (platform: string) => {
    switch (platform.toLowerCase()) {
      case "youtube":
      case "youtube-shorts":
        return "🎬";
      case "tiktok":
        return "🎵";
      case "instagram":
        return "📸";
      default:
        return "📱";
    }
  };

  const getEngagementRate = () => {
    if (!analytics?.views || analytics.views === 0) return 0;
    const engagements =
      (analytics.likes || 0) +
      (analytics.comments || 0) +
      (analytics.shares || 0);
    return ((engagements / analytics.views) * 100).toFixed(2);
  };

  const getTrend = (current?: number, previous?: number) => {
    if (!current || !previous) return null;
    if (current > previous) return "up";
    if (current < previous) return "down";
    return "same";
  };

  const getTrendPercentage = (current?: number, previous?: number) => {
    if (!current || !previous || previous === 0) return null;
    return (((current - previous) / previous) * 100).toFixed(1);
  };

  // Get previous analytics for trend comparison
  const previousAnalytics =
    analytics?.analyticsHistory?.[analytics.analyticsHistory.length - 2];
  const currentAnalytics =
    analytics?.analyticsHistory?.[analytics.analyticsHistory.length - 1];

  const TrendIcon = ({ trend }: { trend: string | null }) => {
    if (trend === "up")
      return <TrendingUp className="w-4 h-4 text-green-500" />;
    if (trend === "down")
      return <TrendingDown className="w-4 h-4 text-red-500" />;
    return <Minus className="w-4 h-4 text-gray-400" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <BarChart3 className="w-6 h-6" />
            Video Analytics
          </h2>
          <p className="text-muted-foreground">
            Performance metrics for your filmed hook
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={onBack}>
            Back
          </Button>
          <Button
            onClick={handleRefreshAnalytics}
            disabled={isRefreshing || !hook.videoUrl}
            className="flex items-center gap-2"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`}
            />
            Refresh Data
          </Button>
          {hook.videoUrl && (
            <Button
              variant="outline"
              onClick={() => window.open(hook.videoUrl, "_blank")}
              className="flex items-center gap-2"
            >
              <ExternalLink className="w-4 h-4" />
              View Video
            </Button>
          )}
        </div>
      </div>

      {/* Hook Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Original Hook</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="p-4 bg-purple-50 dark:bg-purple-950/20 rounded-lg">
            <p className="font-medium text-purple-900 dark:text-purple-100">
              {hook.hookText}
            </p>
            <p className="text-sm text-purple-700 dark:text-purple-300 mt-1">
              {hook.hookReasoning}
            </p>
            <div className="flex items-center gap-4 mt-3 text-xs text-purple-600 dark:text-purple-400">
              <span>Liked: {formatDate(hook.likedAt)}</span>
              {hook.videoAddedAt && (
                <span>Filmed: {formatDate(hook.videoAddedAt)}</span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Video Info */}
      {analytics && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {getPlatformIcon(analytics.platform)} Video Information
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  Platform
                </label>
                <p className="text-lg capitalize">
                  {analytics.platform.replace("-", " ")}
                </p>
              </div>
              <div>
                <label className="text-sm font-medium text-muted-foreground">
                  Posted
                </label>
                <p className="text-lg">{formatDate(analytics.postDate)}</p>
              </div>
              {analytics.title && (
                <div className="md:col-span-2">
                  <label className="text-sm font-medium text-muted-foreground">
                    Title
                  </label>
                  <p className="text-lg">{analytics.title}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Analytics */}
      {analytics ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Views */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Views
                  </p>
                  <p className="text-2xl font-bold">
                    {formatNumber(analytics.views)}
                  </p>
                  {getTrend(
                    currentAnalytics?.views,
                    previousAnalytics?.views,
                  ) && (
                    <div className="flex items-center gap-1 mt-1">
                      <TrendIcon
                        trend={getTrend(
                          currentAnalytics?.views,
                          previousAnalytics?.views,
                        )}
                      />
                      <span className="text-xs text-muted-foreground">
                        {getTrendPercentage(
                          currentAnalytics?.views,
                          previousAnalytics?.views,
                        )}
                        %
                      </span>
                    </div>
                  )}
                </div>
                <Eye className="w-8 h-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>

          {/* Likes */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Likes
                  </p>
                  <p className="text-2xl font-bold">
                    {formatNumber(analytics.likes)}
                  </p>
                  {getTrend(
                    currentAnalytics?.likes,
                    previousAnalytics?.likes,
                  ) && (
                    <div className="flex items-center gap-1 mt-1">
                      <TrendIcon
                        trend={getTrend(
                          currentAnalytics?.likes,
                          previousAnalytics?.likes,
                        )}
                      />
                      <span className="text-xs text-muted-foreground">
                        {getTrendPercentage(
                          currentAnalytics?.likes,
                          previousAnalytics?.likes,
                        )}
                        %
                      </span>
                    </div>
                  )}
                </div>
                <Heart className="w-8 h-8 text-red-500" />
              </div>
            </CardContent>
          </Card>

          {/* Comments */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Comments
                  </p>
                  <p className="text-2xl font-bold">
                    {formatNumber(analytics.comments)}
                  </p>
                  {getTrend(
                    currentAnalytics?.comments,
                    previousAnalytics?.comments,
                  ) && (
                    <div className="flex items-center gap-1 mt-1">
                      <TrendIcon
                        trend={getTrend(
                          currentAnalytics?.comments,
                          previousAnalytics?.comments,
                        )}
                      />
                      <span className="text-xs text-muted-foreground">
                        {getTrendPercentage(
                          currentAnalytics?.comments,
                          previousAnalytics?.comments,
                        )}
                        %
                      </span>
                    </div>
                  )}
                </div>
                <MessageCircle className="w-8 h-8 text-green-500" />
              </div>
            </CardContent>
          </Card>

          {/* Shares */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    {analytics.platform === "instagram" ? "Shares" : "Shares"}
                  </p>
                  <p className="text-2xl font-bold">
                    {formatNumber(analytics.shares)}
                  </p>
                  {getTrend(
                    currentAnalytics?.shares,
                    previousAnalytics?.shares,
                  ) && (
                    <div className="flex items-center gap-1 mt-1">
                      <TrendIcon
                        trend={getTrend(
                          currentAnalytics?.shares,
                          previousAnalytics?.shares,
                        )}
                      />
                      <span className="text-xs text-muted-foreground">
                        {getTrendPercentage(
                          currentAnalytics?.shares,
                          previousAnalytics?.shares,
                        )}
                        %
                      </span>
                    </div>
                  )}
                </div>
                <Share className="w-8 h-8 text-purple-500" />
              </div>
            </CardContent>
          </Card>
        </div>
      ) : !hook.videoUrl ? (
        <Card>
          <CardContent className="p-8 text-center">
            <BarChart3 className="w-12 h-12 mx-auto mb-4 text-gray-300" />
            <h3 className="text-lg font-semibold mb-2">No Video URL</h3>
            <p className="text-muted-foreground">
              Add a video URL to this hook to view analytics.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-8 text-center">
            <div className="animate-pulse">
              <BarChart3 className="w-12 h-12 mx-auto mb-4 text-gray-300" />
              <h3 className="text-lg font-semibold mb-2">
                Loading Analytics...
              </h3>
              <p className="text-muted-foreground">
                Fetching the latest data for your video.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Engagement Summary */}
      {analytics && (
        <Card>
          <CardHeader>
            <CardTitle>Engagement Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="text-center">
                <p className="text-2xl font-bold text-blue-600">
                  {getEngagementRate()}%
                </p>
                <p className="text-sm text-muted-foreground">Engagement Rate</p>
              </div>
              {analytics.bookmarks && (
                <div className="text-center">
                  <p className="text-2xl font-bold text-yellow-600">
                    {formatNumber(analytics.bookmarks)}
                  </p>
                  <p className="text-sm text-muted-foreground">Bookmarks</p>
                </div>
              )}
              <div className="text-center">
                <p className="text-2xl font-bold text-green-600">
                  {formatNumber(
                    (analytics.likes || 0) +
                      (analytics.comments || 0) +
                      (analytics.shares || 0),
                  )}
                </p>
                <p className="text-sm text-muted-foreground">
                  Total Engagements
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Last Updated */}
      {analytics?.lastUpdated && (
        <div className="text-center text-sm text-muted-foreground">
          Last updated: {formatDate(analytics.lastUpdated)}
        </div>
      )}
    </div>
  );
};
