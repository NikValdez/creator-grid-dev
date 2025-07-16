import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Doc, Id } from "@cvx/_generated/dataModel";
import { FileVideo, Link, Loader2, Plus, Target, Upload } from "lucide-react";
import { Link as RouterLink, useNavigate } from "@tanstack/react-router";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { formatCurrency, formatNumber, truncateText } from "@/utils/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConvexError } from "convex/values";
import { Route as PartnershipsRoute } from "@/routes/_app/_auth/partnerships/$partnershipId";
import PlatformIcon from "@/components/Generic/PlatformIcon";
import { Route as SettingsRoute } from "@/routes/_app/_auth/dashboard/_layout.settings.index";
import StatCard from "@/components/Generic/StatCard";
import StatusBadge from "@/components/Generic/StatusBadge";
import { Textarea } from "@/components/ui/textarea";
import { TooltipProvider } from "@/components/ui/tooltip";
import { User } from "~/types";
import { api } from "@cvx/_generated/api";
import { buttonVariants } from "@/components/ui/button-util";
import { cn } from "@/utils/misc.js";
import { format } from "date-fns";
import grid25Image from "@/assets/grid25.png";
import { useAccount } from "@/state/useAccount";
import { useAction } from "convex/react";
import { useToast } from "@/components/ui/use-toast";
import { useUploadFiles } from "@xixixao/uploadstuff/react";

const NewPostDialog = ({
  campaign,
  contract,
  refetchDashboardData,
  user,
}: {
  campaign: Partial<Doc<"campaigns">> | undefined;
  contract: Partial<Doc<"creatorContracts">> | undefined;
  refetchDashboardData: () => void;
  user: User | null | undefined;
}) => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [url, setUrl] = useState("");
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMode, setUploadMode] = useState<"url" | "video">("url");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Check if user has social accounts connected (same logic as navigation)
  const hasSocials =
    user?.creatorSocials && Object.keys(user.creatorSocials).length > 0;

  const createPost = useAction(api.videos.addPartnershipVideo);
  const [isLoading, setIsLoading] = useState(false);

  // Video upload functionality
  const generateUploadUrl = useConvexMutation(api.app.generateUploadUrl);
  const { mutateAsync: createProject } = useMutation({
    mutationFn: useConvexMutation(
      api.creator_internal_videos.createCreatorVideoProject,
    ),
  });

  const { startUpload } = useUploadFiles(generateUploadUrl, {
    onUploadComplete: async (uploaded) => {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      try {
        const uploadResponse = uploaded[0].response as {
          storageId: Id<"_storage">;
        };

        const projectId = await createProject({
          contractId: contract?._id as Id<"creatorContracts">,
          accountType: "creator",
          videoStorageId: uploadResponse.storageId,
          title: newProjectTitle,
        });

        toast({
          title: "Video project created",
          description: "Your video has been uploaded and is ready for review",
        });

        // Navigate to the partnership videos tab
        navigate({
          to: PartnershipsRoute.fullPath,
          params: { partnershipId: contract?._id as string },
          search: { tab: "videos", projectId: projectId },
        });

        // Reset form
        setNewProjectTitle("");
        setUploadMode("url");
        refetchDashboardData();
      } catch (error) {
        console.error("Error creating video project:", error);
        toast({
          title: "Error creating video project",
          description: "There was an error creating your video project",
          variant: "destructive",
        });
      } finally {
        setIsUploading(false);
      }
    },
    onUploadError: () => {
      toast({
        title: "Error uploading video",
        description: "There was an error uploading your video",
        variant: "destructive",
      });
      setIsUploading(false);
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url) return;

    try {
      setIsLoading(true);
      await createPost({
        url,
        contractId: contract?._id as Id<"creatorContracts">,
      });

      // Reset form
      setUrl("");
      setUploadMode("url");
      refetchDashboardData();
    } catch (error) {
      console.error("Failed to create post:", error);
      toast({
        title: "Failed to create post",
        description:
          error instanceof ConvexError
            ? error.data
            : "An error occurred, please make sure you own this content and check if you've linked the social media account to your profile",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleVideoUpload = (files: File[]) => {
    if (!newProjectTitle.trim()) {
      toast({
        title: "Missing title",
        description: "Please provide a title for your video project",
        variant: "destructive",
      });
      return;
    }

    if (files.length === 0) {
      toast({
        title: "No video selected",
        description: "Please select a video file to upload",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);
    startUpload(files);
  };

  // Check if campaign is active
  const isCampaignActive = campaign?.status === "active";
  const isInfluencerCampaign = campaign?.type === "influencer";

  if (!contract || !campaign || !isCampaignActive) {
    return (
      <button
        className={cn(
          buttonVariants({ variant: "default" }),
          "flex items-center gap-2 cursor-not-allowed opacity-50",
        )}
        disabled
        title={
          !contract || !campaign
            ? "You need to be working on an active campaign to create a post"
            : "Campaign has ended - cannot add new posts"
        }
      >
        <Plus className="h-4 w-4" />
        Add New Post
      </button>
    );
  }

  // Check if user has social accounts connected - if not, redirect to settings
  if (!hasSocials) {
    return (
      <Dialog>
        <DialogTrigger asChild>
          <button
            className={cn(
              buttonVariants({ variant: "default" }),
              "flex items-center gap-2",
            )}
          >
            <Plus className="h-4 w-4" />
            Add New Post
          </button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Connect Social Media Accounts</DialogTitle>
            <DialogDescription>
              You need to connect your social media accounts before you can add
              posts. This helps us verify your content and track performance.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 flex flex-col gap-4 text-center">
            <div className="rounded-lg border border-border bg-secondary/20 p-4">
              <div className="mb-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/20">
                  <svg
                    className="h-6 w-6 text-red-600 dark:text-red-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth="1.5"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                    />
                  </svg>
                </div>
              </div>
              <h3 className="text-sm font-medium text-primary">
                No Social Accounts Connected
              </h3>
              <p className="mt-1 text-xs text-primary/60">
                Connect your social media accounts to start creating posts and
                tracking performance.
              </p>
            </div>
          </div>

          <DialogFooter className="mt-4">
            <Button
              onClick={() => {
                navigate({ to: SettingsRoute.fullPath });
              }}
              className="w-full"
            >
              Go to Settings
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          className={cn(
            buttonVariants({ variant: "default" }),
            "flex items-center gap-2",
          )}
        >
          <Plus className="h-4 w-4" />
          Add New Post
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add New Post</DialogTitle>
          <DialogDescription>
            {isInfluencerCampaign
              ? "Add a published post URL or upload a video for approval before posting."
              : "Add details about your new content post."}
          </DialogDescription>
        </DialogHeader>

        {/* Mode Toggle for Influencer Campaigns */}
        {isInfluencerCampaign && (
          <div className="flex rounded-lg border border-input p-1">
            <button
              type="button"
              className={`flex-1 px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                uploadMode === "url"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setUploadMode("url")}
            >
              <Link className="h-4 w-4 mr-2 inline" />
              Published Post
            </button>
            <button
              type="button"
              className={`flex-1 px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                uploadMode === "video"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setUploadMode("video")}
            >
              <Upload className="h-4 w-4 mr-2 inline" />
              Upload for Approval
            </button>
          </div>
        )}

        {uploadMode === "url" ? (
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="url" className="text-sm font-medium text-primary">
                Post URL
              </label>
              <div className="flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2">
                <Link className="h-4 w-4 text-muted-foreground" />
                <input
                  id="url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                  required
                />
              </div>
            </div>

            <DialogFooter className="mt-4">
              <Button
                type="submit"
                disabled={!url || isLoading}
                className="flex items-center gap-2"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Add Post
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-primary">
                Project Title
              </label>
              <input
                type="text"
                value={newProjectTitle}
                onChange={(e) => setNewProjectTitle(e.target.value)}
                className="w-full px-3 py-2 border border-input rounded-lg bg-background"
                placeholder="e.g., App Feature Showcase"
              />
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-primary">
                Upload Video
              </label>
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-input p-6 bg-background">
                <Upload className="mb-2 h-8 w-8 text-muted-foreground" />
                <p className="mb-1 text-sm font-medium">Upload your video</p>
                <p className="mb-4 text-xs text-muted-foreground">
                  {!newProjectTitle.trim()
                    ? "Enter a project title to continue"
                    : "Select a video file to upload for review"}
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={async (e) => {
                    const files = Array.from(e.target.files || []);
                    if (files.length > 0) {
                      handleVideoUpload(files);
                    }
                  }}
                />
                <Button
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading || !newProjectTitle.trim()}
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Upload className="mr-2 h-4 w-4" />
                      Select Video
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

const TopPerformersCard = ({ videos }: { videos: Doc<"contractVideos">[] }) => {
  const calculateMedianAndTopPerformers = (videos: Doc<"contractVideos">[]) => {
    if (!videos || videos.length === 0) {
      return {
        median: 0,
        topPerformers: [],
      };
    }

    // Get all view counts and sort them
    const viewCounts = videos
      .map((video) => video.views ?? 0)
      .filter((views) => views > 0)
      .sort((a, b) => a - b);

    if (viewCounts.length === 0) {
      return {
        median: 0,
        topPerformers: [],
      };
    }

    // Calculate median
    const median =
      viewCounts.length % 2 === 0
        ? (viewCounts[Math.floor(viewCounts.length / 2) - 1] +
            viewCounts[Math.floor(viewCounts.length / 2)]) /
          2
        : viewCounts[Math.floor(viewCounts.length / 2)];

    // Find videos with highest multiples of median
    const videosWithMultiples = videos
      .filter((video) => (video.views ?? 0) > 0)
      .map((video) => ({
        ...video,
        multiple: median > 0 ? (video.views ?? 0) / median : 0,
      }))
      .sort((a, b) => b.multiple - a.multiple)
      .slice(0, 5); // Get top 5

    return {
      median,
      topPerformers: videosWithMultiples,
    };
  };

  const { topPerformers } = calculateMedianAndTopPerformers(videos);

  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-primary/60">
          Top Performers vs Median
        </h3>
        <Target className="h-5 w-5 text-primary/60" />
      </div>
      <div className="space-y-2">
        {topPerformers.length > 0 ? (
          <div className="space-y-2">
            {topPerformers.map((video) => (
              <div
                key={video._id}
                className="flex items-center justify-between text-sm"
              >
                <a
                  href={video.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline truncate flex-1 mr-2"
                  title={video.title}
                >
                  {truncateText(video.title ?? "No title")}
                </a>
                <span className="font-semibold text-primary">
                  {video.multiple.toFixed(1)}x
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-lg text-primary">No videos</p>
        )}
      </div>
    </div>
  );
};

const ContestDialog = ({
  video,
  onContestSubmitted,
}: {
  video: Doc<"contractVideos">;
  onContestSubmitted: () => void;
}) => {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [contestReason, setContestReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const contestMutation = useConvexMutation(api.videos.contestVideoDecision);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contestReason.trim()) {
      toast({
        title: "Contest reason required",
        description: "Please provide a reason for contesting this decision",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      await contestMutation({
        videoId: video._id,
        contestReason: contestReason.trim(),
      });

      toast({
        title: "Contest submitted",
        description: "Your contest has been submitted for manual review",
      });

      setIsOpen(false);
      setContestReason("");
      onContestSubmitted();
    } catch (error) {
      console.error("Error contesting decision:", error);
      toast({
        title: "Error submitting contest",
        description:
          error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Contest
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Contest Video Rejection</DialogTitle>
          <DialogDescription>
            Please explain why you believe this video should be approved. This
            will be sent to the app founders for manual review.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="contestReason"
              className="text-sm font-medium text-primary"
            >
              Reason for Contest
            </label>
            <Textarea
              id="contestReason"
              value={contestReason}
              onChange={(e) => setContestReason(e.target.value)}
              placeholder="Explain why you believe this video meets the requirements..."
              className="mt-1"
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!contestReason.trim() || isSubmitting}
            >
              {isSubmitting ? "Submitting..." : "Submit Contest"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

// Simple component for CiR campaigns - just shows published videos
const SimpleTotalVideosCard = ({
  publishedCount,
  logo,
}: {
  publishedCount: number;
  logo?: string;
}) => {
  return (
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-primary/60">Total Videos</h3>
        {logo ? (
          <img src={logo} alt="App logo" className="h-6 w-6 rounded-full" />
        ) : (
          <FileVideo className="h-5 w-5 text-primary/60" />
        )}
      </div>
      <div className="mt-2">
        <p className="text-3xl font-semibold text-primary">{publishedCount}</p>
        <p className="text-sm text-primary/60">published</p>
      </div>
    </Card>
  );
};

// Custom component for the total videos stat with breakdown (for influencer campaigns)
const TotalVideosCard = ({
  publishedCount,
  videoStatusCounts,
  logo,
  onUnpublishedClick,
}: {
  publishedCount: number;
  videoStatusCounts: {
    draft: number;
    review: number;
    approved: number;
    needs_revision: number;
  };
  logo?: string;
  onUnpublishedClick: () => void;
}) => {
  const totalUnpublished = Object.values(videoStatusCounts).reduce(
    (sum, count) => sum + count,
    0,
  );
  const totalVideos = publishedCount + totalUnpublished;

  const formatStatusLabel = (status: string) => {
    switch (status) {
      case "draft":
        return "Drafts";
      case "review":
        return "In Review";
      case "approved":
        return "Approved";
      case "needs_revision":
        return "To Revise";
      default:
        return status;
    }
  };

  // Calculate main categories
  const draftCount = videoStatusCounts.draft;
  const pendingCount =
    videoStatusCounts.review +
    videoStatusCounts.approved +
    videoStatusCounts.needs_revision;

  // Calculate percentages for the 3-category stacked bar
  const getMainStatusData = () => {
    if (totalVideos === 0) return [];

    const statuses = [
      {
        key: "published",
        count: publishedCount,
        label: "Published",
        color: "bg-blue-500",
      },
      {
        key: "draft",
        count: draftCount,
        label: "In Draft",
        color: "bg-slate-400",
      },
      {
        key: "pending",
        count: pendingCount,
        label: "Pending",
        color: "bg-amber-500",
      },
    ];

    return statuses
      .filter((status) => status.count > 0)
      .map((status) => ({
        ...status,
        percentage: (status.count / totalVideos) * 100,
      }));
  };

  const mainStatusData = getMainStatusData();

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-primary/60">
          Videos:{" "}
          <span className="font-semibold text-primary">{totalVideos}</span>{" "}
          total in project
        </h3>
        {logo ? (
          <img src={logo} alt="App logo" className="h-6 w-6 rounded-full" />
        ) : (
          <FileVideo className="h-5 w-5 text-primary/60" />
        )}
      </div>

      {/* Main Status Categories */}
      <div className="mt-4 space-y-3">
        {/* Main categories display */}
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <div className="text-2xl font-semibold text-blue-600">
              {publishedCount}
            </div>
            <div className="text-xs text-primary/60">Published</div>
          </div>
          <div>
            <div className="text-2xl font-semibold text-slate-600">
              {draftCount}
            </div>
            <div className="text-xs text-primary/60">In Draft</div>
          </div>
          <div>
            <div className="text-2xl font-semibold text-amber-600">
              {pendingCount}
            </div>
            <div className="text-xs text-primary/60">Pending</div>
          </div>
        </div>

        {/* Horizontal Stacked Bar for main categories */}
        {totalVideos > 0 && (
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
            {mainStatusData.map((status) => (
              <div
                key={status.key}
                className={`${status.color} transition-all duration-300`}
                style={{ width: `${status.percentage}%` }}
                title={`${status.label}: ${status.count} (${status.percentage.toFixed(1)}%)`}
              />
            ))}
          </div>
        )}

        {/* Detailed clickable badges */}
        {totalUnpublished > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            {Object.entries(videoStatusCounts)
              .filter(([_, count]) => count > 0)
              .map(([status, count]) => {
                const getButtonColor = (status: string) => {
                  switch (status) {
                    case "draft":
                      return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
                    case "review":
                      return "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800";
                    case "approved":
                      return "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800";
                    case "needs_revision":
                      return "bg-red-100 text-red-800 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800";
                    default:
                      return "bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700";
                  }
                };

                return (
                  <button
                    key={status}
                    onClick={onUnpublishedClick}
                    className={`
                      inline-flex items-center justify-between px-3 py-2
                      rounded-lg border text-xs font-medium
                      transition-all duration-200 ease-in-out
                      hover:scale-105 hover:shadow-sm
                      ${getButtonColor(status)}
                    `}
                  >
                    <span className="truncate">
                      {formatStatusLabel(status)}
                    </span>
                    <span className="ml-2 font-semibold">{count}</span>
                  </button>
                );
              })}
          </div>
        )}
      </div>
    </Card>
  );
};

export default function CreatorDashboard({
  user,
}: {
  user: User | undefined | null;
}) {
  const { contractId } = useAccount();

  const navigate = useNavigate();

  const selectedContract = user?.creatorPartnerships.find(
    (partnership) => partnership._id === contractId,
  );

  const { data: dashboardData, refetch: refetchDashboardData } = useQuery({
    ...convexQuery(api.dashboard.getCreatorDashboard, {
      contractId: contractId as Id<"creatorContracts">,
    }),
    enabled: !!contractId,
  });

  // Handler for unpublished videos click - navigate to videos overview or show message
  const handleUnpublishedVideosClick = () => {
    navigate({
      to: "/partnerships/$partnershipId",
      params: { partnershipId: contractId as Id<"creatorContracts"> },
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        tab: "videos",
      }),
    });
  };

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        {dashboardData?.videos.length === 0 && (
          <div className="flex justify-end items-center gap-2 relative bottom-36">
            <Button
              variant="secondary"
              onClick={() =>
                navigate({
                  to: "/partnerships/$partnershipId",
                  params: { partnershipId: selectedContract?._id },
                })
              }
              disabled={!selectedContract?._id}
              className="flex items-center gap-2"
            >
              View Partnership
            </Button>
            <NewPostDialog
              campaign={selectedContract?.campaign}
              contract={selectedContract}
              refetchDashboardData={refetchDashboardData}
              user={user}
            />
          </div>
        )}

        {/* Stats Section */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4 relative bottom-12">
          <StatCard
            title="Total Earnings"
            value={formatCurrency(
              (dashboardData?.earningsFlatFee ?? 0) +
                (dashboardData?.earningsPerVideoBonus ?? 0) +
                (dashboardData?.earningsCPM ?? 0),
            )}
            subtitle=""
            logo={selectedContract?.app.logo}
          />
          {dashboardData?.campaign?.type === "CiR" ||
          dashboardData?.campaign?.type === "challenge" ? (
            <SimpleTotalVideosCard
              publishedCount={dashboardData?.videos.length ?? 0}
              logo={selectedContract?.app.logo}
            />
          ) : (
            <TotalVideosCard
              publishedCount={dashboardData?.videos.length ?? 0}
              videoStatusCounts={
                dashboardData?.videoStatusCounts ?? {
                  draft: 0,
                  review: 0,
                  approved: 0,
                  needs_revision: 0,
                }
              }
              logo={selectedContract?.app.logo}
              onUnpublishedClick={handleUnpublishedVideosClick}
            />
          )}
          <div className="rounded-lg border border-border bg-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-medium text-primary/60">
                View Analytics
              </h3>
              {selectedContract?.app.logo && (
                <img
                  src={selectedContract.app.logo}
                  alt={selectedContract.app.name}
                  className="h-6 w-6 rounded-full"
                />
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-primary/60">Total Views</span>
                <span className="text-xl font-bold text-primary">
                  {formatNumber(dashboardData?.totalViews ?? 0)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-primary/60">
                  Median Views Per Video
                </span>
                <span className="text-xl font-bold text-primary">
                  {formatNumber(Math.round(dashboardData?.medianViews ?? 0))}
                </span>
              </div>
            </div>
          </div>
          <TopPerformersCard videos={dashboardData?.videos ?? []} />
        </div>

        {/* Table Section */}
        <div className="rounded-lg border border-border bg-card relative bottom-12">
          <div className="flex items-center justify-between p-6">
            <div className="flex items-center gap-4">
              <h2 className="text-xl font-medium text-primary">
                Content Overview
              </h2>
            </div>

            {dashboardData?.videos.length !== 0 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() =>
                    navigate({
                      to: "/partnerships/$partnershipId",
                      params: { partnershipId: selectedContract?._id },
                    })
                  }
                  disabled={!selectedContract?._id}
                  className="flex items-center gap-2"
                >
                  View Partnership
                </Button>
                <NewPostDialog
                  campaign={selectedContract?.campaign}
                  contract={selectedContract}
                  refetchDashboardData={refetchDashboardData}
                  user={user}
                />
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            {dashboardData?.videos.length === 0 ? (
              <div className="p-8">
                {dashboardData?.campaign?._id ===
                "nd7f46a8fdvef2b71s7m4tpgkn7kr5cg" ? (
                  <div className="max-w-4xl mx-auto prose prose-sm dark:prose-invert">
                    <div className="text-center mb-8">
                      <h1 className="text-3xl font-bold text-primary mb-4">
                        🚀 Getting Started with the Voicepal Creator Challenge
                      </h1>
                      <p className="text-lg text-primary/80">
                        Welcome to the challenge! We're excited to have you
                        onboard :)
                      </p>
                      <p className="text-base text-primary/70 mt-2">
                        Whether you're a seasoned creator or trying this out for
                        the first time, this guide will walk you through{" "}
                        <strong>how to join, create, post, and get paid</strong>
                        , step by step.
                      </p>
                    </div>

                    <div className="relative aspect-video w-full mb-8">
                      <iframe
                        src="https://www.loom.com/embed/e04d70b621dd44b68a0e8472918e3e9c?sid=021b8a39-3e3e-4880-b4d8-3cc8d15f0de8"
                        frameBorder="0"
                        allowFullScreen
                        className="absolute inset-0 w-full h-full"
                      ></iframe>
                    </div>

                    <div className="border-t border-border pt-8">
                      <h2 className="text-xl font-semibold text-primary mb-6 flex items-center gap-2">
                        🧭 Step-by-Step: Your CreatorGrid Launch Checklist
                      </h2>

                      <div className="space-y-8">
                        {/* Step 1 */}
                        <div className="bg-card border border-border rounded-lg p-6">
                          <h3 className="text-lg font-semibold text-primary mb-4 flex items-center gap-2">
                            ✅ Step 1: Get to Know Voicepal
                          </h3>
                          <p className="text-primary/80 mb-4">
                            Before you make content, explore the app. This is
                            the best way to make something genuine and helpful.
                          </p>
                          <ol className="list-decimal list-inside space-y-2 text-primary/80">
                            <li>
                              <a
                                href="https://go.sparkle.so/vp-challenge-brief"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 hover:underline font-medium"
                              >
                                Download Voicepal
                              </a>{" "}
                              on mobile or use the desktop version
                            </li>
                            <li>
                              <strong>
                                Use the code:{" "}
                                <code className="bg-secondary px-2 py-1 rounded text-sm">
                                  GRID25
                                </code>
                              </strong>{" "}
                              after logging in to get full access for free
                              during the challenge.
                              <img
                                src={grid25Image}
                                alt="Grid25 code redemption"
                                className="mt-2 rounded-lg border border-border"
                              />
                            </li>
                            <li>
                              Explore:
                              <ul className="list-disc list-inside ml-4 mt-2 space-y-1">
                                <li>
                                  🎥{" "}
                                  <a
                                    href="https://www.youtube.com/watch?v=Us-DUuT-iVU"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-600 hover:underline font-medium"
                                  >
                                    Ali Abdaal's app walkthrough
                                  </a>
                                </li>
                                <li>
                                  🧭{" "}
                                  <a
                                    href="https://www.notion.so/Voicepal-Creator-Playbook-Content-Direction-Guidelines-2321a88ee85c8050b359e4647e069864?pvs=21"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-600 hover:underline font-medium"
                                  >
                                    The Creator Playbook
                                  </a>{" "}
                                  (with tips, walkthroughs, and examples)
                                </li>
                                <li>
                                  🔍 The <strong>Get Inspired tab</strong>{" "}
                                  inside Voicepal to see viral content from
                                  similar tools.
                                  <ul className="list-disc list-inside ml-4 mt-1 space-y-1">
                                    <li>
                                      <strong>
                                        Similar App's Viral Content
                                      </strong>{" "}
                                      see successful content made by other apps.
                                    </li>
                                    <li>
                                      <strong>Other Creator Videos</strong> see
                                      what others are making about Voicepal,
                                      filter by likes, views, or date.
                                    </li>
                                  </ul>
                                </li>
                              </ul>
                            </li>
                          </ol>
                        </div>

                        {/* Step 2 */}
                        <div className="bg-card border border-border rounded-lg p-6">
                          <h3 className="text-lg font-semibold text-primary mb-4 flex items-center gap-2">
                            ✅ Step 2: Make your 1st video to Join the Challenge
                          </h3>
                          <p className="text-primary/80 mb-4">
                            You can post{" "}
                            <strong>short-form or long-form</strong> content as
                            TikToks, Reels, Shorts, or full YouTube videos.
                          </p>
                          <div className="mb-4">
                            <h4 className="font-medium text-primary mb-2">
                              Tips for success:
                            </h4>
                            <ul className="list-disc list-inside space-y-1 text-primary/80">
                              <li>
                                <strong>Start with a relatable problem.</strong>{" "}
                                A problem that you, your friends and your
                                audience have.
                              </li>
                              <li>
                                <strong>Show how the app helps</strong> (on
                                mobile or desktop)
                              </li>
                              <li>
                                Add a <strong>clear CTA</strong> (e.g. "Download
                                Voicepal!")
                              </li>
                              <li>
                                Use <strong>viral storytelling hooks</strong>{" "}
                                (like productivity hacks, journaling tips, etc.)
                              </li>
                              <li>
                                Be real, helpful, and relatable.{" "}
                                <strong>The more inspiring, the better!</strong>
                              </li>
                              <li>
                                <strong>Don't overthink it</strong>. You can
                                always do more content later, and every view
                                counts!
                              </li>
                            </ul>
                          </div>
                          <p className="text-primary/80">
                            That's it! Your video's performance (views,
                            earnings, etc.) will now show up on the dashboard.
                          </p>

                          <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                            <h4 className="font-medium text-primary mb-2">
                              🛠 Need help to get good ideas?
                            </h4>
                            <ul className="list-disc list-inside space-y-1 text-primary/80">
                              <li>
                                Join a{" "}
                                <strong>Daily Office Hours session</strong> with
                                our team (led by Ali's Head of Socials) to get
                                hands-on help. Spots are limited:{" "}
                                <a
                                  href="https://calendly.com/melina-at-ali-abdaal/voicepal-creator-office-hours"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-blue-600 hover:underline font-medium"
                                >
                                  Book Here
                                </a>
                              </li>
                              <li>
                                <strong>
                                  Keep an eye out for a daily email from Ali's
                                  Head of Socials (via creators@creatorgrid.io)
                                </strong>
                                . She'll be sharing tips, ideas and best
                                practices.
                              </li>
                              <li>
                                <strong>
                                  Check out the "Get Inspired" tab
                                </strong>{" "}
                                at the top of this screen
                              </li>
                            </ul>
                          </div>
                        </div>

                        {/* Step 3 */}
                        <div className="bg-card border border-border rounded-lg p-6">
                          <h3 className="text-lg font-semibold text-primary mb-4 flex items-center gap-2">
                            ✅ Step 3: Connect Your Social Accounts and post
                            your first video
                          </h3>
                          <p className="text-primary/80 mb-4">
                            📌 Once your 1st video is ready to go:
                          </p>
                          <ol className="list-decimal list-inside space-y-2 text-primary/80 mb-4">
                            <li>
                              Go to the top right corner and click your{" "}
                              <strong>avatar</strong>.
                            </li>
                            <li>
                              Click <strong>"Settings"</strong>.
                            </li>
                            <li>
                              Hit the big red button:{" "}
                              <strong>"Add Socials"</strong>.
                            </li>
                            <li>
                              Connect up to one account per platform:
                              <ul className="list-disc list-inside ml-4 mt-2 space-y-1">
                                <li>
                                  <strong>1x TikTok</strong>
                                </li>
                                <li>
                                  <strong>1x Instagram</strong>
                                </li>
                                <li>
                                  <strong>1x YouTube</strong>
                                </li>
                              </ul>
                            </li>
                          </ol>

                          <div className="bg-yellow-50 dark:bg-yellow-900/20 p-3 rounded-lg mb-4">
                            <p className="text-sm text-yellow-800 dark:text-yellow-300">
                              ⚠️ Only videos posted on these connected accounts
                              will be tracked and eligible for payout.
                            </p>
                          </div>

                          <ol
                            start={5}
                            className="list-decimal list-inside space-y-2 text-primary/80 mb-4"
                          >
                            <li>
                              Once this is ready, go back to the{" "}
                              <strong>main dashboard</strong> on CreatorGrid:
                              <ul className="list-disc list-inside ml-4 mt-2 space-y-1">
                                <li>
                                  Click <strong>"+ Add New Post"</strong>
                                </li>
                                <li>
                                  Paste the <strong>public link</strong> to your
                                  video
                                </li>
                              </ul>
                            </li>
                          </ol>

                          <p className="text-sm text-primary/60 italic mb-4">
                            *It must match one of the connected accounts. Random
                            links won't work.*
                          </p>

                          <p className="text-primary/80">You can:</p>
                          <ul className="list-disc list-inside space-y-1 text-primary/80">
                            <li>
                              Use your{" "}
                              <strong>existing personal accounts</strong>, or
                            </li>
                            <li>
                              Create a <strong>new one</strong> for this
                              challenge (just don't use "Voicepal" in the
                              handle, names like{" "}
                              <code className="bg-secondary px-1 py-0.5 rounded text-xs">
                                @voicedaily
                              </code>{" "}
                              or{" "}
                              <code className="bg-secondary px-1 py-0.5 rounded text-xs">
                                @writeflow.ai
                              </code>{" "}
                              are totally fine!)
                            </li>
                          </ul>
                        </div>

                        {/* FAQ Section */}
                        <div className="bg-card border border-border rounded-lg p-6">
                          <h3 className="text-lg font-semibold text-primary mb-4 flex items-center gap-2">
                            📚 FAQ
                          </h3>

                          <div className="space-y-6">
                            <div>
                              <h4 className="font-medium text-primary mb-3">
                                🔸 CONTENT & POSTING
                              </h4>
                              <div className="space-y-3">
                                <div>
                                  <p className="font-medium text-primary/90">
                                    Q: Can I post the same video on multiple
                                    platforms?
                                  </p>
                                  <p className="text-primary/80">
                                    Yes! In fact, we recommend it to boost your
                                    reach. Just make sure all platforms are
                                    connected in CreatorGrid.
                                  </p>
                                </div>
                                <div>
                                  <p className="font-medium text-primary/90">
                                    Q: Can I post in a language other than
                                    English?
                                  </p>
                                  <p className="text-primary/80">
                                    No, all videos must be in{" "}
                                    <strong>English</strong> for this challenge.
                                  </p>
                                </div>
                                <div>
                                  <p className="font-medium text-primary/90">
                                    Q: Can I mention Voicepal in the handle or
                                    username?
                                  </p>
                                  <p className="text-primary/80">
                                    No. Please don't use "Voicepal" in any
                                    account name. Alternatives like{" "}
                                    <code className="bg-secondary px-1 py-0.5 rounded text-xs">
                                      @voicehacks
                                    </code>{" "}
                                    or{" "}
                                    <code className="bg-secondary px-1 py-0.5 rounded text-xs">
                                      @aivoicegenius
                                    </code>{" "}
                                    are fine.
                                  </p>
                                </div>
                              </div>
                            </div>

                            <div>
                              <h4 className="font-medium text-primary mb-3">
                                🔸 PAYMENTS & PERFORMANCE
                              </h4>
                              <div className="space-y-3">
                                <div>
                                  <p className="font-medium text-primary/90">
                                    Q: How do I earn money?
                                  </p>
                                  <p className="text-primary/80">
                                    You'll earn based on{" "}
                                    <strong>
                                      CPM (cost per thousand views)
                                    </strong>
                                    . We automatically track your video views
                                    and update your earnings in the dashboard.
                                    You'll be able to track them there.
                                  </p>
                                </div>
                                <div>
                                  <p className="font-medium text-primary/90">
                                    Q: When and how do I get paid?
                                  </p>
                                  <p className="text-primary/80">
                                    Payments will be sent after the challenge
                                    ends. We'll ask you to upload your bank
                                    details (via our partner Stripe) and pay you
                                    via bank transfer, directly through Stripe.
                                  </p>
                                </div>
                              </div>
                            </div>

                            <div>
                              <h4 className="font-medium text-primary mb-3">
                                🔸 ACCESS & SUPPORT
                              </h4>
                              <div className="space-y-3">
                                <div>
                                  <p className="font-medium text-primary/90">
                                    Q: What's the code to get free access to the
                                    app?
                                  </p>
                                  <p className="text-primary/80">
                                    Use{" "}
                                    <strong>
                                      <code className="bg-secondary px-2 py-1 rounded text-sm">
                                        GRID25
                                      </code>
                                    </strong>{" "}
                                    after logging in to unlock unlimited
                                    Voicepal access for the duration of the
                                    challenge.
                                  </p>
                                </div>
                                <div>
                                  <p className="font-medium text-primary/90">
                                    Q: Where do I ask questions or get help?
                                  </p>
                                  <ul className="list-disc list-inside space-y-1 text-primary/80">
                                    <li>
                                      <a
                                        href="https://calendly.com/melina-at-ali-abdaal/voicepal-creator-office-hours"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-blue-600 hover:underline font-medium"
                                      >
                                        Daily Office Hours
                                      </a>
                                    </li>
                                    <li>
                                      Bug reports: Click your avatar → "Report a
                                      bug"
                                    </li>
                                  </ul>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Troubleshooting */}
                        <div className="bg-card border border-border rounded-lg p-6">
                          <h3 className="text-lg font-semibold text-primary mb-4 flex items-center gap-2">
                            🛠 If You Get Stuck...
                          </h3>
                          <p className="text-primary/80">
                            Click on your{" "}
                            <strong>avatar {">"} Report a bug</strong> to flag
                            technical issues
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12">
                    <p className="mb-4 text-lg text-primary/60">
                      No published posts yet
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <TooltipProvider>
                <table className="w-full">
                  <thead className="border-b border-border bg-secondary">
                    <tr>
                      <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                        Title
                      </th>
                      <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                        App
                      </th>
                      <th className="w-16 px-6 py-3 text-center text-sm font-medium text-primary/60">
                        Platform
                      </th>
                      {dashboardData?.campaign?.type === "challenge" && (
                        <th className="px-6 py-3 text-center text-sm font-medium text-primary/60">
                          Status
                        </th>
                      )}
                      <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                        Views
                      </th>
                      <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                        Likes
                      </th>
                      <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                        Bookmarks
                      </th>
                      <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                        Shares
                      </th>
                      <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                        Comments
                      </th>
                      <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                        Earnings
                      </th>
                      <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                        Date Posted
                      </th>
                      <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                        Last Updated
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {dashboardData?.videos.map((post) => {
                      return (
                        <tr key={post._id} className="hover:bg-secondary/50">
                          <td className="px-6 py-4">
                            <a
                              href={post.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm text-primary hover:underline"
                              title={post.title}
                            >
                              {truncateText(post.title ?? "No title")}
                            </a>
                          </td>
                          <td className="px-6 py-4">
                            <RouterLink
                              to="/partnerships/$partnershipId"
                              params={{ partnershipId: post.contractId }}
                              className="hover:underline"
                            >
                              {selectedContract?.app.name}
                            </RouterLink>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex justify-center">
                              <PlatformIcon platform={post.platform ?? ""} />
                            </div>
                          </td>
                          {dashboardData?.campaign?.type === "challenge" && (
                            <td className="px-6 py-4">
                              <div className="flex items-center justify-center gap-2">
                                <StatusBadge
                                  status={post.status || "pending"}
                                  clickable={true}
                                  video={post}
                                  campaignType={dashboardData?.campaign?.type}
                                />
                                {post.status === "rejected" &&
                                  !post.manualReviewReason && (
                                    <ContestDialog
                                      video={post}
                                      onContestSubmitted={refetchDashboardData}
                                    />
                                  )}
                              </div>
                            </td>
                          )}
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {formatNumber(post.views)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {formatNumber(post.likes)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {post.platform === "youtube" ||
                            post.platform === "tiktok"
                              ? "N/A"
                              : formatNumber(post.bookmarks)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {post.platform === "youtube"
                              ? "N/A"
                              : formatNumber(post.shares)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {formatNumber(post.comments)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm font-medium text-primary">
                            <span
                              className={
                                post.status === "rejected"
                                  ? "line-through opacity-60"
                                  : ""
                              }
                            >
                              {formatCurrency(post.earnings || 0)}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {post.postDate
                              ? format(new Date(post.postDate), "dd/MM/yy")
                              : ""}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {post.lastUpdated
                              ? format(new Date(post.lastUpdated), "dd/MM/yy")
                              : "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TooltipProvider>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
