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
import { formatCurrency, formatNumber } from "@/utils/format";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Route as CreatorProfileRoute } from "@/routes/_app/_auth/creators/$creatorId/index";
import PlatformIcon from "../Generic/PlatformIcon";
import StatCard from "../Generic/StatCard";
import StatusBadge from "../Generic/StatusBadge";
import { api } from "@cvx/_generated/api";
import { calculateEarningsForContract } from "@cvx/helpers";
import { convexQuery } from "@convex-dev/react-query";
import { format } from "date-fns";
import { useAccount } from "@/state/useAccount";
import { useAction } from "convex/react";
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
      .slice(0, 4); // Get top 4

    return {
      median,
      topPerformers: videosWithMultiples,
    };
  };

  const { median, topPerformers } = calculateMedianAndTopPerformers(videos);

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
      <div className="text-sm text-primary/60">
        Median: {formatNumber(median)} views
      </div>
    </Card>
  );
};

// Custom component for the total videos stat with breakdown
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
        return "Need Revision";
      default:
        return status;
    }
  };

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-primary/60">Total Videos</h3>
        <FileVideo className="h-5 w-5 text-primary/60" />
      </div>
      <div className="mt-2">
        <p className="text-3xl font-semibold text-primary">{totalVideos}</p>
      </div>
      <div className="mt-4 space-y-1">
        <div className="text-sm text-primary/80">
          {publishedCount} published
        </div>
        {totalUnpublished > 0 && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(videoStatusCounts)
                .filter(([_, count]) => count > 0)
                .map(([status, count]) => {
                  const getStatusColor = (status: string) => {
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
                        ${getStatusColor(status)}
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
          </div>
        )}
      </div>
    </Card>
  );
};

// Define the contract status type
type ContractStatus = "pendingApproval" | "active" | "completed" | "terminated";

export default function AppDashboard() {
  const navigate = useNavigate();
  const { appId } = useAccount();
  const { toast } = useToast();

  // State for contract status filter
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([
    "active",
  ]);
  const [hasInitialized, setHasInitialized] = useState(false);
  const [downloadingVideos, setDownloadingVideos] = useState<Set<string>>(
    new Set(),
  );

  const { data: dashboardData } = useQuery(
    convexQuery(api.dashboard.getAppFoundersDashboard, {
      appId: appId as Id<"apps">,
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

  // Initialize selectedStatuses with ["active"] when data loads (only once)
  useEffect(() => {
    if (allStatuses.length > 0 && !hasInitialized) {
      // Keep the default ["active"] selection
      setHasInitialized(true);
    }
  }, [allStatuses.length, hasInitialized]);

  // Filter creators and videos based on selected contract statuses
  const filteredCreators =
    dashboardData?.allCreators.filter(
      (creator) =>
        creator.contract?.status &&
        selectedStatuses.includes(creator.contract.status),
    ) || [];

  const filteredCreatorIds = new Set(
    filteredCreators.map((creator) => creator._id),
  );

  const filteredVideos =
    dashboardData?.publishedVideos.filter((video) =>
      filteredCreatorIds.has(video.creatorId),
    ) || [];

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

  const handleUnpublishedVideosClick = () => {
    navigate({ to: "/dashboard/videosoverview" });
  };

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        {/* Stats Section */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <StatCard
            title="Total to Pay Out"
            value={formatCurrency(
              dashboardData?.unpaidCreatorContractsToPay ?? 0,
            )}
            subtitle="Pending creator payments"
            icon={<DollarSign className="h-5 w-5 text-primary/60" />}
          />
          <TotalVideosCard
            publishedCount={filteredVideos.length}
            videoStatusCounts={filteredVideoStatusCounts}
            onUnpublishedClick={handleUnpublishedVideosClick}
          />
          <StatCard
            title="Total Views"
            value={formatNumber(
              filteredVideos.reduce(
                (sum: number, video: Video) => sum + (video.views ?? 0),
                0,
              ),
            )}
            subtitle="Across all posts"
            icon={<Eye className="h-5 w-5 text-primary/60" />}
          />
          <MedianPerformanceCard videos={filteredVideos} />
        </div>

        <Tabs defaultValue="posts" className="w-full">
          <div className="flex items-center justify-between">
            <TabsList>
              <TabsTrigger value="posts">Posts</TabsTrigger>
              <TabsTrigger value="creators">Creators</TabsTrigger>
            </TabsList>

            {/* Contract Status Filter */}
            {allStatuses.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Filter className="h-4 w-4 mr-2" />
                    Filter ({selectedStatuses.length}/{allStatuses.length})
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
                    Showing {filteredCreators.length} of{" "}
                    {dashboardData?.allCreators.length || 0} creators
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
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
                        const creator = filteredCreators.find(
                          (c) => c._id === post.creatorId,
                        );
                        const isDownloading = downloadingVideos.has(post._id);
                        return (
                          <tr key={post._id} className="hover:bg-secondary/50">
                            <td className="px-6 py-4">
                              <a
                                href={post.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sm text-primary hover:underline"
                              >
                                {post.title}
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
                                <PlatformIcon platform={post.platform ?? ""} />
                              </div>
                            </td>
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
                              {formatCurrency(post.earnings ?? 0)}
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
                {!filteredCreators || filteredCreators.length === 0 ? (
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
                      {filteredCreators.map((creator) => {
                        const creatorVideos = filteredVideos.filter(
                          (video: Video) => video.creatorId === creator._id,
                        );
                        const totalViews = creatorVideos.reduce(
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
                          creatorVideos,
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
                              {creatorVideos.length}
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
        </Tabs>
      </div>
    </div>
  );
}
