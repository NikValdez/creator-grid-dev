import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ExternalLink, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Id } from "~/convex/_generated/dataModel";
import { Separator } from "@/components/ui/separator";

interface CreatorProfile {
  _id: Id<"exp__creatorProfile">;
  handle: string;
  platform: string;
  name: string;
  bio: string;
  followers: number;
  videos: number;
  image?: string;
  contentNiche?: string[];
  topContentTopics?: string[];
  contentStyle?: string;
  audienceAnalysis?: string;
}

interface TopVideo {
  _id: string;
  title?: string;
  views?: number;
  likes?: number;
  commentCount: number;
  videoUrl?: string;
}

interface ProfileAnalysisProps {
  creatorProfile: CreatorProfile | null;
  topVideos?: TopVideo[];
  isAnalyzing?: boolean;
  onAnalyzeProfile?: () => void;
  selectedAccountHandle?: string;
}

const formatNumber = (num: number) => {
  return new Intl.NumberFormat("en-US", { notation: "compact" }).format(num);
};

export const ProfileAnalysis = ({
  creatorProfile,
  topVideos,
  isAnalyzing = false,
  onAnalyzeProfile,
  selectedAccountHandle,
}: ProfileAnalysisProps) => {
  return (
    <div className="space-y-6">
      {/* Profile Analysis */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Profile Analysis</CardTitle>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                AI-generated insights for {selectedAccountHandle}
              </p>
            </div>
            {!creatorProfile && !isAnalyzing && onAnalyzeProfile && (
              <Button
                onClick={onAnalyzeProfile}
                disabled={isAnalyzing}
                variant="outline"
              >
                Analyze Profile
              </Button>
            )}
            {isAnalyzing && (
              <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyzing profile...
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {creatorProfile ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                {/* Account Stats */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-lg">Account Overview</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg">
                      <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                        {formatNumber(creatorProfile.followers)}
                      </div>
                      <div className="text-sm text-gray-600 dark:text-gray-400">
                        Followers
                      </div>
                    </div>
                    <div className="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg">
                      <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                        {creatorProfile.videos}
                      </div>
                      <div className="text-sm text-gray-600 dark:text-gray-400">
                        Videos
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bio Section */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-lg">Bio</h3>
                  {creatorProfile.bio ? (
                    <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg">
                      <p className="text-sm text-gray-700 dark:text-gray-300">
                        {creatorProfile.bio}
                      </p>
                    </div>
                  ) : (
                    <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg">
                      <p className="text-sm text-gray-500 dark:text-gray-400 italic">
                        No bio available for this profile
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* AI Analysis */}
              {creatorProfile.contentNiche &&
              creatorProfile.topContentTopics &&
              creatorProfile.contentStyle &&
              creatorProfile.audienceAnalysis ? (
                <div className="space-y-6">
                  {/* Content Niche and Top Content Topics - Side by side */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <h3 className="font-semibold text-lg mb-3">
                        Content Niche
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {creatorProfile.contentNiche.map(
                          (niche: string, index: number) => (
                            <Badge key={index} variant="secondary">
                              {niche}
                            </Badge>
                          ),
                        )}
                      </div>
                    </div>
                    <div>
                      <h3 className="font-semibold text-lg mb-3">
                        Top Content Topics
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {creatorProfile.topContentTopics.map(
                          (topic: string, index: number) => (
                            <Badge key={index} variant="outline">
                              {topic}
                            </Badge>
                          ),
                        )}
                      </div>
                    </div>
                  </div>

                  <Separator />

                  {/* Content Style Analysis and Audience Analysis - Side by side */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <h3 className="font-semibold text-lg mb-3">
                        Content Style Analysis
                      </h3>
                      <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg">
                        <ul className="text-sm text-gray-700 dark:text-gray-300 space-y-2">
                          {creatorProfile.contentStyle
                            ?.split("\n• ")
                            .map((point, index) => {
                              // Skip empty points and clean up the text
                              const cleanPoint = point.trim();
                              if (!cleanPoint) return null;

                              return (
                                <li
                                  key={index}
                                  className="flex items-start gap-2"
                                >
                                  <span className="text-blue-500 dark:text-blue-400 mt-1 flex-shrink-0">
                                    •
                                  </span>
                                  <span>{cleanPoint}</span>
                                </li>
                              );
                            })
                            .filter(Boolean)}
                        </ul>
                      </div>
                    </div>
                    <div>
                      <h3 className="font-semibold text-lg mb-3">
                        Audience Analysis
                      </h3>
                      <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg">
                        <ul className="text-sm text-gray-700 dark:text-gray-300 space-y-2">
                          {creatorProfile.audienceAnalysis
                            ?.split("\n• ")
                            .map((point, index) => {
                              // Skip empty points and clean up the text
                              const cleanPoint = point.trim();
                              if (!cleanPoint) return null;

                              return (
                                <li
                                  key={index}
                                  className="flex items-start gap-2"
                                >
                                  <span className="text-green-500 dark:text-green-400 mt-1 flex-shrink-0">
                                    •
                                  </span>
                                  <span>{cleanPoint}</span>
                                </li>
                              );
                            })
                            .filter(Boolean)}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8">
                  <Loader2 className="w-8 h-8 mx-auto mb-4 animate-spin text-blue-500" />
                  <p className="text-lg font-semibold">
                    Generating AI Insights
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Analyzing content style, topics, and audience patterns...
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-500 mt-2">
                    This may take 2-5 minutes. The page will update
                    automatically when complete.
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12">
              <p className="text-gray-500 dark:text-gray-400 mb-4">
                Click "Analyze Profile" to get AI-powered insights for this
                account
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Top Videos - Only show when profile analysis is complete */}
      {creatorProfile &&
        creatorProfile.contentNiche &&
        creatorProfile.topContentTopics &&
        creatorProfile.contentStyle &&
        creatorProfile.audienceAnalysis && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                  />
                </svg>
                <CardTitle>Top Recent Videos</CardTitle>
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Your most recent videos ranked by views
              </p>
            </CardHeader>
            <CardContent>
              {topVideos && topVideos.length > 0 ? (
                <div className="space-y-4">
                  {topVideos.map((video, index) => (
                    <div
                      key={video._id}
                      className="flex items-start gap-4 p-4 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                    >
                      {/* Video Thumbnail */}
                      <div className="flex-shrink-0">
                        <div className="w-24 h-16 bg-gray-200 dark:bg-gray-700 rounded flex items-center justify-center">
                          <svg
                            className="w-8 h-8 text-gray-400"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                            />
                          </svg>
                        </div>
                      </div>

                      {/* Video Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-medium text-sm text-gray-900 dark:text-gray-100 line-clamp-2">
                            {video.title || "Untitled Video"}
                          </h4>
                          <span className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                            #{index + 1}
                          </span>
                        </div>

                        {/* Video Metrics */}
                        <div className="flex items-center gap-4 mt-2 text-xs text-gray-500 dark:text-gray-400">
                          {video.views && (
                            <div className="flex items-center gap-1">
                              <svg
                                className="w-3 h-3"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                />
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                                />
                              </svg>
                              <span>{formatNumber(video.views)}</span>
                            </div>
                          )}
                          {video.likes && (
                            <div className="flex items-center gap-1">
                              <svg
                                className="w-3 h-3"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                                />
                              </svg>
                              <span>{formatNumber(video.likes)}</span>
                            </div>
                          )}
                          <span>{video.commentCount} comments</span>
                        </div>

                        {/* Video URL Link */}
                        {video.videoUrl && (
                          <a
                            href={video.videoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 mt-2 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            View Video
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-gray-500 dark:text-gray-400">
                    No videos found for this creator
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}
    </div>
  );
};
