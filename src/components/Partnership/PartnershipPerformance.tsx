import { Card } from "@/components/ui/card";
import { Id } from "@cvx/_generated/dataModel";
import { api } from "@cvx/_generated/api";
import { formatCurrency } from "@/utils/format";
import { formatDate } from "@/utils/format";
import { useAccount } from "@/state/useAccount";
import { useQuery } from "convex/react";

interface PartnershipPerformanceProps {
  contractId: Id<"creatorContracts">;
  requiredVideoCount: number;
  flatFeePerVideo: number;
  cpm: number;
  minimumViewsRequiredPerVideo: number;
  maximumPaymentCapPerVideo: number;
}

export function PartnershipPerformance({
  contractId,
  requiredVideoCount,
  flatFeePerVideo,
  cpm,
  minimumViewsRequiredPerVideo,
  maximumPaymentCapPerVideo,
}: PartnershipPerformanceProps) {
  const { creatorId } = useAccount();

  const videos = useQuery(
    api.partnerships.getPartnershipHistoricalPerformance,
    {
      contractId,
      accountType: creatorId ? "creator" : "founder",
    },
  );

  if (!videos) {
    return (
      <div className="grid gap-6">
        <Card>
          <div className="p-6">
            <h2 className="text-lg font-medium text-primary">Loading...</h2>
          </div>
        </Card>
      </div>
    );
  }

  // Calculate earnings for a single video
  const calculateVideoEarnings = (views: number | undefined) => {
    const viewEarnings = Math.min(
      ((views || 0) * cpm) / 1000,
      maximumPaymentCapPerVideo,
    );
    return views && views >= minimumViewsRequiredPerVideo
      ? viewEarnings + flatFeePerVideo
      : flatFeePerVideo;
  };

  // Group videos by month
  const videosByMonth = videos.reduce(
    (acc, video) => {
      const date = new Date(video.postDate || video._creationTime);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

      if (!acc[monthKey]) {
        acc[monthKey] = [];
      }
      acc[monthKey].push(video);
      return acc;
    },
    {} as Record<string, typeof videos>,
  );

  // Calculate current month's performance
  const currentDate = new Date();
  const currentMonthKey = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}`;
  const currentMonthVideos = videosByMonth[currentMonthKey] || [];

  const currentMonthPerformance = {
    videosPosted: currentMonthVideos.length,
    totalViews: currentMonthVideos.reduce(
      (sum, video) => sum + (video.views || 0),
      0,
    ),
    totalEarnings: currentMonthVideos.reduce(
      (sum, video) => sum + calculateVideoEarnings(video.views),
      0,
    ),
    remainingVideos: Math.max(
      0,
      requiredVideoCount - currentMonthVideos.length,
    ),
  };

  // Calculate previous months' performance
  const previousMonths = Object.entries(videosByMonth)
    .filter(([month]) => month !== currentMonthKey)
    .sort((a, b) => b[0].localeCompare(a[0])) // Sort by date descending
    .map(([month, monthVideos]) => {
      const [year, monthNum] = month.split("-");
      const monthName = new Date(
        parseInt(year),
        parseInt(monthNum) - 1,
      ).toLocaleString("default", { month: "long", year: "numeric" });

      return {
        month: monthName,
        monthKey: month,
        videos: monthVideos.sort(
          (a, b) =>
            new Date(b.postDate || b._creationTime).getTime() -
            new Date(a.postDate || a._creationTime).getTime(),
        ),
        videosPosted: monthVideos.length,
        totalViews: monthVideos.reduce(
          (sum, video) => sum + (video.views || 0),
          0,
        ),
        totalEarnings: monthVideos.reduce(
          (sum, video) => sum + calculateVideoEarnings(video.views),
          0,
        ),
      };
    });

  return (
    <div className="grid gap-6">
      <Card>
        <div className="p-6">
          <h2 className="text-lg font-medium text-primary">
            Current Month Performance
          </h2>
          <div className="mt-4 grid grid-cols-4 gap-4">
            <div className="rounded-lg bg-secondary p-4">
              <p className="text-sm text-primary/60">Videos Posted</p>
              <p className="text-2xl font-medium text-primary">
                {currentMonthPerformance.videosPosted}/{requiredVideoCount}
              </p>
              <p className="text-xs text-primary/60">
                {currentMonthPerformance.remainingVideos} remaining
              </p>
            </div>
            <div className="rounded-lg bg-secondary p-4">
              <p className="text-sm text-primary/60">Total Views</p>
              <p className="text-2xl font-medium text-primary">
                {currentMonthPerformance.totalViews.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg bg-secondary p-4">
              <p className="text-sm text-primary/60">Total Earnings</p>
              <p className="text-2xl font-medium text-primary">
                {formatCurrency(currentMonthPerformance.totalEarnings)}
              </p>
            </div>
            <div className="rounded-lg bg-secondary p-4">
              <p className="text-sm text-primary/60">Avg. Earnings/Video</p>
              <p className="text-2xl font-medium text-primary">
                {formatCurrency(
                  currentMonthPerformance.videosPosted > 0
                    ? currentMonthPerformance.totalEarnings /
                        currentMonthPerformance.videosPosted
                    : 0,
                )}
              </p>
            </div>
          </div>

          {currentMonthVideos.length > 0 && (
            <div className="mt-6">
              <h3 className="text-sm font-medium text-primary">
                Videos This Month
              </h3>
              <div className="mt-2 space-y-3">
                {currentMonthVideos
                  .sort(
                    (a, b) =>
                      new Date(b.postDate || b._creationTime).getTime() -
                      new Date(a.postDate || a._creationTime).getTime(),
                  )
                  .map((video) => {
                    const earnings = calculateVideoEarnings(video.views);
                    return (
                      <div
                        key={video._id}
                        className="flex items-center justify-between rounded-lg border border-border bg-card p-4"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="truncate font-medium text-primary">
                            {video.title || "Untitled Video"}
                          </p>
                          {video.postDate && (
                            <p className="text-sm text-primary/60">
                              Posted{" "}
                              {formatDate(
                                new Date(video.postDate).toISOString(),
                              )}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-6 ml-4">
                          <div className="text-right">
                            <p className="text-sm text-primary/60">Views</p>
                            <p className="font-medium text-primary">
                              {(video.views || 0).toLocaleString()}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm text-primary/60">Earnings</p>
                            <p className="font-medium text-primary">
                              {formatCurrency(earnings)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </Card>

      {previousMonths.length > 0 && (
        <Card>
          <div className="p-6">
            <h2 className="text-lg font-medium text-primary">
              Previous Months
            </h2>
            <div className="mt-4 space-y-6">
              {previousMonths.map((month) => (
                <div key={month.monthKey}>
                  <div className="rounded-lg bg-secondary p-4">
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-primary">{month.month}</p>
                      <p className="text-sm text-primary/60">
                        {month.videosPosted}/{requiredVideoCount} videos
                      </p>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-sm text-primary/60">Total Views</p>
                        <p className="text-lg font-medium text-primary">
                          {month.totalViews.toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-primary/60">
                          Total Earnings
                        </p>
                        <p className="text-lg font-medium text-primary">
                          {formatCurrency(month.totalEarnings)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 space-y-3">
                    {month.videos.map((video) => {
                      const earnings = calculateVideoEarnings(video.views);
                      return (
                        <div
                          key={video._id}
                          className="flex items-center justify-between rounded-lg border border-border bg-card p-4"
                        >
                          <div className="flex-1 min-w-0">
                            <p className="truncate font-medium text-primary">
                              {video.title || "Untitled Video"}
                            </p>
                            {video.postDate && (
                              <p className="text-sm text-primary/60">
                                Posted{" "}
                                {formatDate(
                                  new Date(video.postDate).toISOString(),
                                )}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-6 ml-4">
                            <div className="text-right">
                              <p className="text-sm text-primary/60">Views</p>
                              <p className="font-medium text-primary">
                                {(video.views || 0).toLocaleString()}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-sm text-primary/60">
                                Earnings
                              </p>
                              <p className="font-medium text-primary">
                                {formatCurrency(earnings)}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
