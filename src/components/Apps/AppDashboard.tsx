import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Doc, Id } from "@cvx/_generated/dataModel";
import {
  DollarSign,
  Download,
  Eye,
  FileVideo,
  Filter,
  Target,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatNumber, truncateText } from "@/utils/format";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import CampaignAnalytics from "./CampaignAnalytics";
import { Card } from "@/components/ui/card";
import { Route as CreatorProfileRoute } from "@/routes/_app/_auth/creators/$creatorId/index";
import PlatformIcon from "../Generic/PlatformIcon";
import StatCard from "../Generic/StatCard";
import StatusBadge from "../Generic/StatusBadge";
import { Textarea } from "@/components/ui/textarea";
import { TooltipProvider } from "@/components/ui/tooltip";
import { api } from "@cvx/_generated/api";
import { calculateEarningsForContract } from "@cvx/helpers";
import { convexQuery } from "@convex-dev/react-query";
import { format } from "date-fns";
import { useAccount } from "@/state/useAccount";
import { useAction } from "convex/react";
import { useConvexMutation } from "@convex-dev/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";

type Video = Doc<"contractVideos">;

// Custom component for the median-based performance stat
const MedianPerformanceCard = ({ videos }: { videos: Video[] }) => {
  const calculateMedianAndTopPerformers = (videos: Video[]) => {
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
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-primary/60">
          Top Performers vs Median
        </h3>
        <Target className="h-5 w-5 text-primary/60" />
      </div>
      <div className="mt-2 mb-4">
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
                  {video.title}
                </a>
                <span className="font-semibold text-primary">
                  {video.multiple.toFixed(1)}x
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-3xl font-semibold text-primary">No videos</p>
        )}
      </div>
    </Card>
  );
};

// Simple component for CiR campaigns - just shows published videos
const SimpleTotalVideosCard = ({
  publishedCount,
}: {
  publishedCount: number;
}) => {
  return (
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-primary/60">Total Videos</h3>
        <FileVideo className="h-5 w-5 text-primary/60" />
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
  onUnpublishedClick,
}: {
  publishedCount: number;
  videoStatusCounts: {
    draft: number;
    review: number;
    approved: number;
    needs_revision: number;
  };
  onUnpublishedClick: (status?: string) => void;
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
        return "To Review";
      case "approved":
        return "Approved";
      case "needs_revision":
        return "Needs Revision";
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
        <FileVideo className="h-5 w-5 text-primary/60" />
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
                    onClick={() => onUnpublishedClick(status)}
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

const ManualReviewDialog = ({
  video,
  onReviewCompleted,
}: {
  video: Video;
  onReviewCompleted?: () => void;
}) => {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [decision, setDecision] = useState<"approved" | "rejected" | "">("");
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const manualReviewMutation = useConvexMutation(
    api.videos.manualReviewVideoDecision,
  );

  // Auto-set decision to "rejected" for already approved videos since that's the only option
  useEffect(() => {
    if (video.status === "approved" && decision === "") {
      setDecision("rejected");
    }
  }, [video.status, decision]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decision) {
      toast({
        title: "Decision required",
        description: "Please select approve or reject",
        variant: "destructive",
      });
      return;
    }

    if (decision === "rejected" && !reason.trim()) {
      toast({
        title: "Rejection reason required",
        description: "Please provide a reason for rejection",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      await manualReviewMutation({
        videoId: video._id,
        decision: decision as "approved" | "rejected",
        reason: reason.trim() || undefined,
      });

      toast({
        title: `Video ${decision}`,
        description:
          video.status === "ai_reviewing"
            ? `AI review overridden - video has been ${decision}`
            : `The video has been ${decision}`,
      });

      setIsOpen(false);
      setDecision("");
      setReason("");
      onReviewCompleted?.();
    } catch (error) {
      console.error("Error making manual review decision:", error);
      toast({
        title: "Error submitting decision",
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
          {video.status === "ai_reviewing"
            ? "Override AI"
            : video.status === "approved"
              ? "Override Approval"
              : "Review"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>
            {video.status === "ai_reviewing"
              ? "Override AI Review"
              : video.status === "approved"
                ? "Override Video Approval"
                : "Manual Video Review"}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4">
          {/* Show different content based on video status */}
          {video.status === "ai_reviewing" && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 dark:bg-blue-900/20 dark:border-blue-800">
              <h4 className="font-medium text-primary mb-2">
                AI Review in Progress
              </h4>
              <p className="text-sm text-primary/80">
                This video is currently being reviewed by AI. You can override
                the AI review and make a decision now.
              </p>
            </div>
          )}

          {video.status === "approved" && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 dark:bg-green-900/20 dark:border-green-800">
              <h4 className="font-medium text-primary mb-2">
                Video Currently Approved
              </h4>
              <p className="text-sm text-primary/80">
                This video was approved by AI. You can reject it if you disagree
                with the approval.
              </p>
            </div>
          )}

          {/* Show contest reason and original rejection for contested videos */}
          {video.contestReason && (
            <div className="bg-secondary border border-border rounded-lg p-4">
              <h4 className="font-medium text-primary mb-2">
                Creator's Contest Reason:
              </h4>
              <p className="text-sm text-primary/80">{video.contestReason}</p>
            </div>
          )}

          {video.rejectionReason && (
            <div className="bg-secondary border border-border rounded-lg p-4">
              <h4 className="font-medium text-primary mb-2">
                Original AI Rejection:
              </h4>
              <p className="text-sm text-primary/80">{video.rejectionReason}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-sm font-medium text-primary">
                Decision
              </label>
              <div className="flex gap-2 mt-2">
                {video.status !== "approved" && (
                  <Button
                    type="button"
                    variant={decision === "approved" ? "default" : "outline"}
                    onClick={() => setDecision("approved")}
                    className="flex-1"
                  >
                    Approve
                  </Button>
                )}
                <Button
                  type="button"
                  variant={decision === "rejected" ? "destructive" : "outline"}
                  onClick={() => setDecision("rejected")}
                  className={video.status === "approved" ? "w-full" : "flex-1"}
                >
                  Reject
                </Button>
              </div>
            </div>

            {decision === "rejected" && (
              <div>
                <label
                  htmlFor="reason"
                  className="text-sm font-medium text-primary"
                >
                  Rejection Reason
                </label>
                <Textarea
                  id="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain why this video doesn't meet the requirements..."
                  className="mt-1"
                  rows={4}
                />
              </div>
            )}

            {decision === "approved" && (
              <div>
                <label
                  htmlFor="approvalNote"
                  className="text-sm font-medium text-primary"
                >
                  Approval Note (Optional)
                </label>
                <Textarea
                  id="approvalNote"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Add any additional comments..."
                  className="mt-1"
                  rows={3}
                />
              </div>
            )}

            <DialogFooter className="pt-4">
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
                disabled={
                  !decision ||
                  (decision === "rejected" && !reason.trim()) ||
                  isSubmitting
                }
              >
                {isSubmitting
                  ? "Submitting..."
                  : video.status === "ai_reviewing"
                    ? `Override AI & ${decision === "approved" ? "Approve" : "Reject"}`
                    : video.status === "approved"
                      ? `Override Approval & ${decision === "approved" ? "Keep Approved" : "Reject"}`
                      : `${decision === "approved" ? "Approve" : "Reject"} Video`}
              </Button>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// Define the contract status type
type ContractStatus = "pendingApproval" | "active" | "completed" | "terminated";

// Define the video status type
type VideoStatus =
  | "ai_reviewing"
  | "needs_manual_review"
  | "approved"
  | "rejected";

export default function AppDashboard({
  campaignId,
}: {
  campaignId: Id<"campaigns">;
}) {
  const navigate = useNavigate();
  const { appId } = useAccount();
  const { toast } = useToast();

  // State for contract status filter
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([
    "active",
  ]);
  // State for video status filter (for challenge campaigns)
  const [selectedVideoStatuses, setSelectedVideoStatuses] = useState<string[]>([
    "approved",
    "needs_manual_review",
  ]);
  const [hasInitialized, setHasInitialized] = useState(false);
  const [downloadingVideos, setDownloadingVideos] = useState<Set<string>>(
    new Set(),
  );

  const { data: dashboardData, isLoading } = useQuery(
    convexQuery(api.dashboard.getAppFoundersDashboard, {
      appId: appId as Id<"apps">,
      campaignId,
    }),
  );

  const getDownloadUrlMutation = useAction(api.socials.getDownloadUrl);

  // Get all unique contract statuses
  const allStatuses: ContractStatus[] = Array.from(
    new Set(
      dashboardData?.allCreators
        .map((creator) => creator.contract?.status)
        .filter((status): status is ContractStatus => status !== undefined) ||
        [],
    ),
  );

  // Get all unique video statuses from all videos (publishedVideos contains all videos, not just published ones)
  const allVideoStatuses: VideoStatus[] = Array.from(
    new Set(
      dashboardData?.publishedVideos
        .map((video) => video.status)
        .filter((status): status is VideoStatus => status !== undefined) || [],
    ),
  );

  // Initialize selectedStatuses with ["active"] when data loads (only once)
  useEffect(() => {
    if (allStatuses.length > 0 && !hasInitialized) {
      // Keep the default ["active"] selection
      setHasInitialized(true);
    }
  }, [allStatuses.length, hasInitialized]);

  // Filter creators and videos based on selected contract statuses
  const filteredCreatorsAndContracts =
    dashboardData?.appCreatorContracts
      .filter((contract) => selectedStatuses.includes(contract.status))
      .map((contract) => {
        const creator = dashboardData?.allCreators.find(
          (c) => c._id === contract.creatorId,
        );
        if (!creator) return null;
        return {
          ...creator,
          contract,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null) || [];

  const filteredCreatorIds = new Set(
    filteredCreatorsAndContracts.map((creator) => creator._id),
  );

  const filteredVideos =
    dashboardData?.publishedVideos.filter((video) => {
      // Filter by contract status (creator must be in filtered list)
      if (!filteredCreatorIds.has(video.creatorId)) {
        return false;
      }

      // For challenge campaigns, also filter by video status
      if (dashboardData?.campaign?.type === "challenge") {
        return selectedVideoStatuses.includes(video.status || "");
      }

      return true;
    }) || [];

  // Calculate filtered video status counts based on selected contract statuses
  const filteredVideoStatusCounts = {
    draft: 0,
    review: 0,
    approved: 0,
    needs_revision: 0,
  };

  if (dashboardData?.videoStatusCountsByContractStatus) {
    selectedStatuses.forEach((status) => {
      const counts = dashboardData.videoStatusCountsByContractStatus[status];
      if (counts) {
        filteredVideoStatusCounts.draft += counts.draft;
        filteredVideoStatusCounts.review += counts.review;
        filteredVideoStatusCounts.approved += counts.approved;
        filteredVideoStatusCounts.needs_revision += counts.needs_revision;
      }
    });
  }

  const handleStatusToggle = (status: string, checked: boolean) => {
    if (checked) {
      setSelectedStatuses((prev) => [...prev, status]);
    } else {
      setSelectedStatuses((prev) => prev.filter((s) => s !== status));
    }
  };

  const handleSelectAll = () => {
    setSelectedStatuses([...allStatuses]);
  };

  const handleSelectNone = () => {
    setSelectedStatuses([]);
  };

  const handleVideoStatusToggle = (status: string, checked: boolean) => {
    if (checked) {
      setSelectedVideoStatuses((prev) => [...prev, status]);
    } else {
      setSelectedVideoStatuses((prev) => prev.filter((s) => s !== status));
    }
  };

  const handleSelectAllVideoStatuses = () => {
    setSelectedVideoStatuses([...allVideoStatuses]);
  };

  const handleSelectNoneVideoStatuses = () => {
    setSelectedVideoStatuses([]);
  };

  const handleCreatorClick = (creatorId: Id<"creators">) => {
    navigate({
      to: CreatorProfileRoute.fullPath,
      params: { creatorId },
    });
  };

  const handleVideoDownload = async (video: Video) => {
    try {
      setDownloadingVideos((prev) => new Set(prev).add(video._id));

      let downloadUrl = video.downloadUrl;

      // If no download URL exists, get it first
      if (!downloadUrl) {
        console.log("No download URL found, fetching...");

        // Show patience message
        toast({
          title: "Preparing download...",
          description:
            "Please be patient, this may take 10 seconds to 2 minutes to process the video download.",
          duration: 5000,
        });

        downloadUrl = await getDownloadUrlMutation({
          contractVideoId: video._id,
          url: video.url,
        });
      }

      if (downloadUrl) {
        // Show success message
        toast({
          title: "Download ready!",
          description: "The video download should start shortly.",
        });

        // Create a temporary anchor element to trigger download
        const link = document.createElement("a");
        link.href = downloadUrl;
        link.download = `${video.title || "video"}.mp4`;
        link.target = "_blank";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        console.error("Failed to get download URL");
        toast({
          title: "Download failed",
          description: "Failed to get download URL. Please try again.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error downloading video:", error);
      toast({
        title: "Download failed",
        description: "Failed to download video. Please try again.",
        variant: "destructive",
      });
    } finally {
      setDownloadingVideos((prev) => {
        const newSet = new Set(prev);
        newSet.delete(video._id);
        return newSet;
      });
    }
  };

  const handleUnpublishedVideosClick = (status?: string) => {
    navigate({
      to: "/dashboard/videosoverview",
      search: status ? { status } : undefined,
    });
  };

  // Show loading state
  if (isLoading) {
    return (
      <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
        <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col items-center justify-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-primary/60">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        {/* Stats Section */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div
            onClick={() => navigate({ to: "/dashboard/payouts" })}
            className="cursor-pointer transition-all duration-200 hover:scale-105 hover:shadow-md"
          >
            <StatCard
              title="Total Cost"
              value={formatCurrency(
                dashboardData?.unpaidCreatorContractsToPay ?? 0,
              )}
              subtitle={`Pending creator payments ${dashboardData?.campaign?.type === "challenge" ? "(approved videos only)" : ""}`}
              icon={<DollarSign className="h-5 w-5 text-primary/60" />}
            />
          </div>
          {dashboardData?.campaign?.type === "CiR" ||
          dashboardData?.campaign?.type === "challenge" ? (
            <SimpleTotalVideosCard publishedCount={filteredVideos.length} />
          ) : (
            <TotalVideosCard
              publishedCount={filteredVideos.length}
              videoStatusCounts={filteredVideoStatusCounts}
              onUnpublishedClick={handleUnpublishedVideosClick}
            />
          )}
          <div className="rounded-lg border border-border bg-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-medium text-primary/60">
                View Analytics
              </h3>
              <Eye className="h-5 w-5 text-primary/60" />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-primary/60">Total Views</span>
                <span className="text-xl font-bold text-primary">
                  {formatNumber(
                    filteredVideos.reduce(
                      (sum: number, video: Video) => sum + (video.views ?? 0),
                      0,
                    ),
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-primary/60">
                  Median Views Per Video
                </span>
                <span className="text-xl font-bold text-primary">
                  {(() => {
                    const viewCounts = filteredVideos
                      .map((video) => video.views ?? 0)
                      .filter((views) => views > 0)
                      .sort((a, b) => a - b);

                    if (viewCounts.length === 0) return formatNumber(0);

                    const median =
                      viewCounts.length % 2 === 0
                        ? (viewCounts[Math.floor(viewCounts.length / 2) - 1] +
                            viewCounts[Math.floor(viewCounts.length / 2)]) /
                          2
                        : viewCounts[Math.floor(viewCounts.length / 2)];

                    return formatNumber(Math.round(median));
                  })()}
                </span>
              </div>
            </div>
          </div>
          <MedianPerformanceCard videos={filteredVideos} />
        </div>

        <Tabs defaultValue="posts" className="w-full">
          <div className="flex items-center justify-between">
            <TabsList>
              <TabsTrigger value="posts">Posts</TabsTrigger>
              <TabsTrigger value="creators">Creators</TabsTrigger>
              <TabsTrigger value="analytics">Analytics</TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-2">
              {/* Contract Status Filter */}
              {allStatuses.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm">
                      <Filter className="h-4 w-4 mr-2" />
                      Contract ({selectedStatuses.length}/{allStatuses.length})
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    <DropdownMenuLabel>
                      Filter by Contract Status
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />

                    <div className="flex items-center justify-between px-2 py-1">
                      <Button
                        onClick={handleSelectAll}
                        variant="ghost"
                        size="sm"
                        className="text-xs h-6 px-2"
                      >
                        All
                      </Button>
                      <Button
                        onClick={handleSelectNone}
                        variant="ghost"
                        size="sm"
                        className="text-xs h-6 px-2"
                      >
                        None
                      </Button>
                    </div>

                    <DropdownMenuSeparator />

                    {allStatuses.map((status) => (
                      <DropdownMenuCheckboxItem
                        key={status}
                        checked={selectedStatuses.includes(status)}
                        onCheckedChange={(checked) =>
                          handleStatusToggle(status, checked)
                        }
                      >
                        <div className="flex items-center space-x-2">
                          <StatusBadge status={status} />
                          <span className="sr-only">
                            {status.replace("_", " ")}
                          </span>
                        </div>
                      </DropdownMenuCheckboxItem>
                    ))}

                    <DropdownMenuSeparator />

                    <div className="px-2 py-1 text-xs text-muted-foreground">
                      Showing {filteredCreatorsAndContracts.length} of{" "}
                      {dashboardData?.allCreators.length || 0} creators
                    </div>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {/* Video Status Filter (for challenge campaigns) */}
              {dashboardData?.campaign?.type === "challenge" &&
                allVideoStatuses.length > 0 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm">
                        <Filter className="h-4 w-4 mr-2" />
                        Video ({selectedVideoStatuses.length}/
                        {allVideoStatuses.length})
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-64">
                      <DropdownMenuLabel>
                        Filter by Video Status
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />

                      <div className="flex items-center justify-between px-2 py-1">
                        <Button
                          onClick={handleSelectAllVideoStatuses}
                          variant="ghost"
                          size="sm"
                          className="text-xs h-6 px-2"
                        >
                          All
                        </Button>
                        <Button
                          onClick={handleSelectNoneVideoStatuses}
                          variant="ghost"
                          size="sm"
                          className="text-xs h-6 px-2"
                        >
                          None
                        </Button>
                      </div>

                      <DropdownMenuSeparator />

                      {allVideoStatuses.map((status) => (
                        <DropdownMenuCheckboxItem
                          key={status}
                          checked={selectedVideoStatuses.includes(status)}
                          onCheckedChange={(checked) =>
                            handleVideoStatusToggle(status, checked)
                          }
                        >
                          <div className="flex items-center space-x-2">
                            <StatusBadge status={status} />
                            <span className="sr-only">
                              {status.replace("_", " ")}
                            </span>
                          </div>
                        </DropdownMenuCheckboxItem>
                      ))}

                      <DropdownMenuSeparator />

                      <div className="px-2 py-1 text-xs text-muted-foreground">
                        Showing {filteredVideos.length} of{" "}
                        {dashboardData?.publishedVideos.length || 0} videos
                      </div>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
            </div>
          </div>

          <TabsContent value="posts" className="mt-4">
            <div className="rounded-lg border border-border bg-card">
              <div className="overflow-x-auto">
                {!filteredVideos || filteredVideos.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12">
                    <p className="mb-4 text-lg text-primary/60">
                      {selectedStatuses.length === 0
                        ? "No contract status selected"
                        : "No content has been posted yet"}
                    </p>
                    <p className="text-sm text-primary/60">
                      {selectedStatuses.length === 0
                        ? "Please select at least one contract status to view posts"
                        : "Content from your creators will appear here once they start posting"}
                    </p>
                  </div>
                ) : (
                  <table className="w-full">
                    <thead className="border-b border-border bg-secondary">
                      <tr>
                        <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                          Title
                        </th>
                        <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                          Creator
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
                          Payout
                        </th>
                        <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                          Date Posted
                        </th>
                        <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                          Last Updated
                        </th>
                        <th className="px-6 py-3 text-center text-sm font-medium text-primary/60">
                          Download
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredVideos.map((post: Video) => {
                        const creator = filteredCreatorsAndContracts.find(
                          (c) => c._id === post.creatorId,
                        );
                        const isDownloading = downloadingVideos.has(post._id);
                        return (
                          <TooltipProvider key={post._id}>
                            <tr className="hover:bg-secondary/50">
                              <td className="px-6 py-4">
                                <a
                                  href={post.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-sm text-primary hover:underline"
                                >
                                  {truncateText(post.title ?? "No title")}
                                </a>
                              </td>
                              <td className="px-6 py-4">
                                <button
                                  onClick={() =>
                                    creator && handleCreatorClick(creator._id)
                                  }
                                  className="text-sm text-primary hover:underline"
                                >
                                  {creator?.name ?? "Unnamed Creator"}
                                </button>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex justify-center">
                                  <PlatformIcon
                                    platform={post.platform ?? ""}
                                  />
                                </div>
                              </td>
                              {dashboardData?.campaign?.type ===
                                "challenge" && (
                                <td className="px-6 py-4">
                                  <div className="flex items-center justify-center gap-2">
                                    <StatusBadge
                                      status={post.status || "pending"}
                                      clickable={true}
                                      video={post}
                                      campaignType={
                                        dashboardData?.campaign?.type
                                      }
                                    />
                                    {(post.status === "needs_manual_review" ||
                                      post.status === "ai_reviewing" ||
                                      post.status === "approved") && (
                                      <ManualReviewDialog video={post} />
                                    )}
                                  </div>
                                </td>
                              )}
                              <td className="px-6 py-4 text-right text-sm text-primary">
                                {formatNumber(post.views ?? 0)}
                              </td>
                              <td className="px-6 py-4 text-right text-sm text-primary">
                                {formatNumber(post.likes ?? 0)}
                              </td>
                              <td className="px-6 py-4 text-right text-sm text-primary">
                                {post.platform === "youtube" ||
                                post.platform === "tiktok"
                                  ? "N/A"
                                  : formatNumber(post.bookmarks ?? 0)}
                              </td>
                              <td className="px-6 py-4 text-right text-sm text-primary">
                                {post.platform === "youtube"
                                  ? "N/A"
                                  : formatNumber(post.shares ?? 0)}
                              </td>
                              <td className="px-6 py-4 text-right text-sm text-primary">
                                {formatNumber(post.comments ?? 0)}
                              </td>
                              <td className="px-6 py-4 text-right text-sm font-medium text-primary">
                                <span
                                  className={
                                    post.status === "rejected"
                                      ? "line-through opacity-60"
                                      : ""
                                  }
                                >
                                  {formatCurrency(post.earnings ?? 0)}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right text-sm text-primary">
                                {post.postDate
                                  ? format(new Date(post.postDate), "dd/MM/yy")
                                  : ""}
                              </td>
                              <td className="px-6 py-4 text-right text-sm text-primary">
                                {post.lastUpdated
                                  ? format(
                                      new Date(post.lastUpdated),
                                      "dd/MM/yy",
                                    )
                                  : "-"}
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex justify-center">
                                  <Button
                                    onClick={() => handleVideoDownload(post)}
                                    disabled={isDownloading}
                                    size="sm"
                                    variant="outline"
                                    className="h-8 w-8 p-0"
                                    title={
                                      isDownloading
                                        ? "Processing download... This may take 10 seconds to 2 minutes"
                                        : "Download video"
                                    }
                                  >
                                    {isDownloading ? (
                                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                                    ) : (
                                      <Download className="h-4 w-4" />
                                    )}
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          </TooltipProvider>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="creators" className="mt-4">
            <div className="rounded-lg border border-border bg-card">
              <div className="overflow-x-auto">
                {!filteredCreatorsAndContracts ||
                filteredCreatorsAndContracts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12">
                    <p className="mb-4 text-lg text-primary/60">
                      {selectedStatuses.length === 0
                        ? "No contract status selected"
                        : "No active creators yet"}
                    </p>
                    <p className="text-sm text-primary/60">
                      {selectedStatuses.length === 0
                        ? "Please select at least one contract status to view creators"
                        : "Partner with creators to start seeing their performance metrics here"}
                    </p>
                  </div>
                ) : (
                  <table className="w-full">
                    <thead className="border-b border-border bg-secondary">
                      <tr>
                        <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                          Creator
                        </th>
                        <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                          Contract Status
                        </th>
                        <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                          Total Views
                        </th>
                        <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                          Total Posts
                        </th>
                        <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                          Total Earnings
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredCreatorsAndContracts.map((creator) => {
                        const creatorVideos = filteredVideos.filter(
                          (video: Video) => video.creatorId === creator._id,
                        );

                        // Filter out rejected videos for earnings calculations
                        const validCreatorVideos = creatorVideos.filter(
                          (video: Video) => video.status !== "rejected",
                        );

                        const totalViews = validCreatorVideos.reduce(
                          (sum: number, video: Video) =>
                            sum + (video.views ?? 0),
                          0,
                        );
                        const {
                          earningsFlatFee,
                          earningsPerVideoBonus,
                          earningsCPM,
                        } = calculateEarningsForContract(
                          creator.contract as Doc<"creatorContracts">,
                          validCreatorVideos,
                        );

                        return (
                          <tr
                            key={creator._id}
                            className="cursor-pointer hover:bg-secondary/50"
                            onClick={() => handleCreatorClick(creator._id)}
                          >
                            <td className="px-6 py-4">
                              <span className="text-sm font-medium text-primary">
                                {creator.name ?? "Unnamed Creator"}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              {creator.contract?.status && (
                                <StatusBadge status={creator.contract.status} />
                              )}
                            </td>
                            <td className="px-6 py-4 text-right text-sm text-primary">
                              {formatNumber(totalViews)}
                            </td>
                            <td className="px-6 py-4 text-right text-sm text-primary">
                              {validCreatorVideos.length}
                            </td>
                            <td className="px-6 py-4 text-right text-sm text-primary">
                              {formatCurrency(
                                earningsFlatFee +
                                  earningsPerVideoBonus +
                                  earningsCPM,
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="analytics" className="mt-4">
            <CampaignAnalytics campaignId={campaignId} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
