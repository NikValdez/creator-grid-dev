import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Copy,
  Instagram,
  Loader2,
  Settings,
  Sparkles,
  Youtube,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAction, useQuery } from "convex/react";
import { useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Id } from "~/convex/_generated/dataModel";
import { Link } from "@tanstack/react-router";
import { Textarea } from "@/components/ui/textarea";
import { TikTokIcon } from "@/components/Generic/PlatformIcon";
import { api } from "~/convex/_generated/api";
import { useToast } from "@/components/ui/use-toast";

interface SocialAccount {
  id: string;
  platform: "instagram" | "youtube" | "tiktok";
  handle: string;
  followers: number;
  posts: number;
}

interface Hook {
  id: string;
  text: string;
  category: string;
  reasoning: string;
  potentialPaths?: string[];
}

const getPlatformIcon = (platform: string) => {
  switch (platform) {
    case "instagram":
      return <Instagram className="w-5 h-5 text-pink-500" />;
    case "youtube":
      return <Youtube className="w-5 h-5 text-red-500" />;
    case "tiktok":
      return <TikTokIcon className="w-5 h-5" />;
    default:
      return null;
  }
};

export const GrowPage = () => {
  const { toast } = useToast();
  const [selectedAccount, setSelectedAccount] = useState<string>("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [isGeneratingHooks, setIsGeneratingHooks] = useState(false);
  const [generatedHooks, setGeneratedHooks] = useState<Hook[]>([]);
  const [creatorProfile, setCreatorProfile] = useState<{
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
  } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [profileHandle, setProfileHandle] = useState<string>("");
  const [profilePlatform, setProfilePlatform] = useState<string>("");

  // Actions for backend processing
  const processYouTubeProfile = useAction(
    api.exp__creatorInsights.exp__processCreatorProfileYT,
  );
  const processInstagramProfile = useAction(
    api.exp__creatorInsights.exp__processCreatorProfileInstagram,
  );
  const processTikTokProfile = useAction(
    api.exp__creatorInsights.exp__processCreatorProfileTikTok,
  );
  const generateHooksAction = useAction(
    api.exp__creatorInsights.exp__generateHooks,
  );

  // Get current user to fetch their social accounts
  const currentUser = useQuery(api.app.getCurrentUser, {});

  // Query the creator profile if we have a handle and platform
  const existingProfile = useQuery(
    api.exp__creatorInsights.exp__getCreatorProfile,
    profileHandle && profilePlatform
      ? { handle: profileHandle, platform: profilePlatform }
      : "skip",
  );

  // Query the top videos for the creator profile
  const topVideos = useQuery(
    api.exp__creatorInsights.exp__getTopCreatorVideos,
    creatorProfile?._id ? { creatorId: creatorProfile._id, limit: 5 } : "skip",
  );

  // Extract social accounts from user data (memoized to prevent recreation on every render)
  const socialAccounts = useMemo(() => {
    const accounts: SocialAccount[] = [];

    if (currentUser?.creator && currentUser.creatorSocials) {
      // Add Instagram accounts
      currentUser.creatorSocials.instagram?.forEach((ig, index) => {
        accounts.push({
          id: `ig_${index}`,
          platform: "instagram",
          handle: ig.handle,
          followers: ig.followerCount || 0,
          posts: ig.postCount || 0,
        });
      });

      // Add YouTube accounts
      currentUser.creatorSocials.youtube?.forEach((yt, index) => {
        accounts.push({
          id: `yt_${index}`,
          platform: "youtube",
          handle: yt.handle,
          followers: yt.followerCount || 0,
          posts: yt.postCount || 0,
        });
      });

      // Add TikTok accounts
      currentUser.creatorSocials.tiktok?.forEach((tt, index) => {
        accounts.push({
          id: `tt_${index}`,
          platform: "tiktok",
          handle: tt.handle,
          followers: tt.followerCount || 0,
          posts: tt.postCount || 0,
        });
      });
    } else {
      // Add mock accounts if no real accounts found
      accounts.push(
        {
          id: "mock_ig_1",
          platform: "instagram",
          handle: "@johndoe",
          followers: 25400,
          posts: 342,
        },
        {
          id: "mock_yt_1",
          platform: "youtube",
          handle: "John Doe",
          followers: 15600,
          posts: 89,
        },
        {
          id: "mock_tt_1",
          platform: "tiktok",
          handle: "@johndoe_official",
          followers: 42300,
          posts: 156,
        },
      );
    }

    return accounts;
  }, [currentUser?.creator, currentUser?.creatorSocials]);

  const selectedAccountData = socialAccounts.find(
    (acc) => acc.id === selectedAccount,
  );

  // Check if we're using mock accounts (no real social accounts connected)
  const hasRealAccounts =
    currentUser?.creator &&
    currentUser.creatorSocials &&
    ((currentUser.creatorSocials.instagram &&
      currentUser.creatorSocials.instagram.length > 0) ||
      (currentUser.creatorSocials.youtube &&
        currentUser.creatorSocials.youtube.length > 0) ||
      (currentUser.creatorSocials.tiktok &&
        currentUser.creatorSocials.tiktok.length > 0));

  // Update profile handle when account selection changes
  useEffect(() => {
    if (selectedAccountData) {
      const handle = selectedAccountData.handle.replace("@", "");
      setProfileHandle(handle);
      setProfilePlatform(selectedAccountData.platform);
    } else {
      setProfileHandle("");
      setProfilePlatform("");
      setCreatorProfile(null);
    }
    // Always reset generated hooks when switching accounts
    setGeneratedHooks([]);
  }, [selectedAccountData]);

  // Update creator profile when existing profile data is loaded or reset when none found
  useEffect(() => {
    if (existingProfile) {
      setCreatorProfile(existingProfile);
    } else if (profileHandle && profilePlatform) {
      // If we have handle and platform but no existing profile, reset the state
      setCreatorProfile(null);
    }
  }, [existingProfile, profileHandle, profilePlatform]);

  const handleAnalyzeAccount = async () => {
    if (!selectedAccount || !selectedAccountData) return;

    setIsAnalyzing(true);

    try {
      let profileId: Id<"exp__creatorProfile"> | undefined;
      const handle = selectedAccountData.handle.replace("@", ""); // Remove @ if present

      // Process profile based on platform
      if (selectedAccountData.platform === "youtube") {
        const result = await processYouTubeProfile({ handle });
        profileId = result || undefined;
      } else if (selectedAccountData.platform === "instagram") {
        const result = await processInstagramProfile({ handle });
        profileId = result || undefined;
      } else if (selectedAccountData.platform === "tiktok") {
        const result = await processTikTokProfile({ handle });
        profileId = result || undefined;
      }

      if (profileId) {
        toast({
          title: "Analysis Started",
          description:
            "Profile analysis is in progress. The profile will update automatically when complete.",
        });
      }
    } catch (error) {
      console.error("Error analyzing profile:", error);
      toast({
        title: "Analysis Failed",
        description: "Failed to analyze the profile. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGenerateHooks = async () => {
    if (!creatorProfile) {
      toast({
        title: "Profile Analysis Required",
        description:
          "Please analyze the profile first before generating hooks.",
        variant: "destructive",
      });
      return;
    }

    setIsGeneratingHooks(true);

    try {
      const result = await generateHooksAction({
        creatorId: creatorProfile._id,
        direction: customPrompt || undefined,
      });

      const hooksWithIds = result.hooks.slice(0, 10).map(
        (
          hook: {
            text: string;
            category: string;
            reasoning: string;
            potentialPaths?: string[];
          },
          index: number,
        ) => ({
          ...hook,
          id: `hook_${index + 1}`,
        }),
      );

      setGeneratedHooks(hooksWithIds); // Limit to 10 hooks as requested

      toast({
        title: "Hooks Generated!",
        description: `Generated ${hooksWithIds.length} unique content hooks.`,
      });
    } catch (error) {
      console.error("Error generating hooks:", error);
      toast({
        title: "Hook Generation Failed",
        description: "Failed to generate hooks. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingHooks(false);
    }
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat("en-US", { notation: "compact" }).format(num);
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({
        title: "Copied to clipboard!",
        description: "Hook has been copied to your clipboard.",
      });
    } catch (err) {
      toast({
        title: "Failed to copy",
        description: "Please try selecting and copying the text manually.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 dark:text-gray-100 mb-2">
            Grow Your Social Media
          </h1>
          <p className="text-lg text-gray-600 dark:text-gray-400">
            AI-powered insights and content hooks for your social media accounts
          </p>
        </div>

        {/* Social Account Selection */}
        <Card>
          <CardHeader>
            <CardTitle>Select Social Media Account</CardTitle>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              {hasRealAccounts
                ? "Choose which social media account you'd like to analyze and generate content for"
                : "Connect your social media accounts to get personalized AI insights and content hooks"}
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {!hasRealAccounts && (
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <Settings className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5" />
                  <div className="flex-1">
                    <h3 className="font-medium text-blue-900 dark:text-blue-100 mb-1">
                      Connect Your Social Accounts
                    </h3>
                    <p className="text-sm text-blue-700 dark:text-blue-300 mb-3">
                      To get the most accurate AI insights and hooks that match
                      your unique style, connect your Instagram, YouTube, or
                      TikTok accounts.
                    </p>
                    <Link to="/dashboard/settings">
                      <Button
                        size="sm"
                        className="bg-blue-600 hover:bg-blue-700"
                      >
                        <Settings className="w-4 h-4 mr-2" />
                        Connect Social Accounts
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            )}

            <Select value={selectedAccount} onValueChange={setSelectedAccount}>
              <SelectTrigger className="w-full">
                <SelectValue
                  placeholder={
                    hasRealAccounts
                      ? "Select a social media account"
                      : "Demo accounts (connect real accounts for better results)"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {socialAccounts.map((account) => (
                  <SelectItem key={account.id} value={account.id}>
                    <div className="flex items-center gap-3">
                      {getPlatformIcon(account.platform)}
                      <div className="flex flex-col">
                        <span className="font-medium">
                          {account.handle}
                          {!hasRealAccounts && (
                            <span className="text-xs text-gray-500 dark:text-gray-400 ml-2">
                              (Demo)
                            </span>
                          )}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {formatNumber(account.followers)} followers •{" "}
                          {account.posts} posts
                        </span>
                      </div>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {/* Profile Analysis */}
        {selectedAccount && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {selectedAccountData &&
                    getPlatformIcon(selectedAccountData.platform)}
                  <div>
                    <CardTitle>Profile Analysis</CardTitle>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      AI-generated insights for {selectedAccountData?.handle}
                    </p>
                  </div>
                </div>
                {!creatorProfile && !isAnalyzing && (
                  <Button
                    onClick={handleAnalyzeAccount}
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
                      <h3 className="font-semibold text-lg">
                        Account Overview
                      </h3>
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
                    <Accordion type="single" collapsible className="w-full">
                      <AccordionItem value="content-niche">
                        <AccordionTrigger>Content Niche</AccordionTrigger>
                        <AccordionContent>
                          <div className="flex flex-wrap gap-2">
                            {creatorProfile.contentNiche.map(
                              (niche: string, index: number) => (
                                <Badge key={index} variant="secondary">
                                  {niche}
                                </Badge>
                              ),
                            )}
                          </div>
                        </AccordionContent>
                      </AccordionItem>

                      <AccordionItem value="top-topics">
                        <AccordionTrigger>Top Content Topics</AccordionTrigger>
                        <AccordionContent>
                          <div className="flex flex-wrap gap-2">
                            {creatorProfile.topContentTopics.map(
                              (topic: string, index: number) => (
                                <Badge key={index} variant="outline">
                                  {topic}
                                </Badge>
                              ),
                            )}
                          </div>
                        </AccordionContent>
                      </AccordionItem>

                      <AccordionItem value="content-style">
                        <AccordionTrigger>
                          Content Style Analysis
                        </AccordionTrigger>
                        <AccordionContent>
                          <p className="text-sm text-gray-700 dark:text-gray-300">
                            {creatorProfile.contentStyle}
                          </p>
                        </AccordionContent>
                      </AccordionItem>

                      <AccordionItem value="engagement">
                        <AccordionTrigger>Audience Analysis</AccordionTrigger>
                        <AccordionContent>
                          <p className="text-sm text-gray-700 dark:text-gray-300">
                            {creatorProfile.audienceAnalysis}
                          </p>
                        </AccordionContent>
                      </AccordionItem>
                    </Accordion>
                  ) : (
                    <div className="text-center py-8">
                      <Loader2 className="w-8 h-8 mx-auto mb-4 animate-spin text-blue-500" />
                      <p className="text-lg font-semibold">
                        Generating AI Insights
                      </p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Analyzing content style, topics, and audience
                        patterns...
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
        )}

        {/* Top Videos - Only show when profile analysis is complete */}
        {selectedAccount &&
          creatorProfile &&
          creatorProfile.contentNiche &&
          creatorProfile.topContentTopics &&
          creatorProfile.contentStyle &&
          creatorProfile.audienceAnalysis && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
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
                  Top 5 Videos
                </CardTitle>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Best performing content from this creator's profile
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
                                  d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                                />
                              </svg>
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

        {/* Hooks Generation - Only show when profile analysis is complete */}
        {selectedAccount &&
          creatorProfile &&
          creatorProfile.contentNiche &&
          creatorProfile.topContentTopics &&
          creatorProfile.contentStyle &&
          creatorProfile.audienceAnalysis && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5" />
                  AI Content Hooks
                </CardTitle>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Generate engaging hooks tailored to your audience and content
                  style
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                {!hasRealAccounts && (
                  <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
                    <p className="text-sm text-amber-800 dark:text-amber-200">
                      <strong>Note:</strong> You're using demo data. Connect
                      your real social accounts to generate hooks that match
                      your actual speaking style and tone.
                    </p>
                  </div>
                )}

                {/* Custom Prompt */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Custom Direction (Optional)
                  </label>
                  <Textarea
                    placeholder="e.g., 'Focus on productivity tips' or 'Create hooks about personal growth'"
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    className="resize-none"
                    rows={3}
                  />
                </div>

                {/* Generate Button */}
                <Button
                  onClick={handleGenerateHooks}
                  disabled={isGeneratingHooks || !creatorProfile}
                  className="w-full"
                >
                  {isGeneratingHooks ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Generating Hooks...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 mr-2" />
                      Generate 10 Content Hooks
                    </>
                  )}
                </Button>

                {/* Generated Hooks */}
                {generatedHooks.length > 0 && (
                  <div className="space-y-4 mt-6">
                    <h3 className="text-lg font-semibold">Generated Hooks</h3>
                    <div className="grid gap-4">
                      {generatedHooks.map((hook, index) => (
                        <div
                          key={hook.id}
                          className="border rounded-lg p-4 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                                  #{index + 1}
                                </span>
                                <Badge variant="secondary" className="text-xs">
                                  {hook.category}
                                </Badge>
                              </div>
                              <p className="font-medium text-gray-900 dark:text-gray-100 mb-2">
                                {hook.text}
                              </p>
                              <p className="text-sm text-gray-600 dark:text-gray-400">
                                {hook.reasoning}
                              </p>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => copyToClipboard(hook.text)}
                            >
                              <Copy className="w-3 h-3 mr-1" />
                              Copy
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
      </div>
    </div>
  );
};
