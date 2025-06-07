import { Card } from "@/components/ui/card";
import { Id } from "@cvx/_generated/dataModel";
import PlatformIcon from "@/components/Generic/PlatformIcon";
import { api } from "@cvx/_generated/api";
import { calculateEarningsForContract } from "@cvx/helpers";
import { formatCurrency } from "@/utils/format";
import { formatDate } from "@/utils/format";
import { useAccount } from "@/state/useAccount";
import { useQuery } from "convex/react";

interface PartnershipPerformanceProps {
  contractId: Id<"creatorContracts">;
}

export function PartnershipPerformance({
  contractId,
}: PartnershipPerformanceProps) {
  const { creatorId } = useAccount();

  const partnershipData = useQuery(
    api.partnerships.getPartnershipHistoricalPerformance,
    {
      contractId,
      accountType: creatorId ? "creator" : "founder",
    },
  );

  if (!partnershipData) {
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

  // Calculate earnings breakdown using the helper function
  const { earningsFlatFee, earningsPerVideoBonus, earningsCPM } =
    calculateEarningsForContract(
      partnershipData.contract,
      partnershipData.videos,
    );

  const totalEarnings = earningsFlatFee + earningsPerVideoBonus + earningsCPM;

  // Sort videos by post date (newest first)
  const sortedVideos = partnershipData.videos.sort(
    (a, b) =>
      new Date(b.postDate || b._creationTime).getTime() -
      new Date(a.postDate || a._creationTime).getTime(),
  );

  return (
    <div className="grid gap-6">
      {/* Earnings Breakdown */}
      <Card>
        <div className="p-6">
          <h2 className="text-lg font-medium text-primary">
            Contract Performance
          </h2>
          <div className="mt-4 grid grid-cols-3 gap-4">
            {partnershipData?.postsLeft !== null &&
            partnershipData?.postsLeft !== undefined ? (
              <div className="rounded-lg bg-secondary p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm text-primary/60">Content Progress</p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-bold text-primary">
                      {partnershipData.videos.length} of{" "}
                      {partnershipData?.totalRequiredVideos ?? 0}
                    </span>
                    <span className="text-xs text-primary/60">
                      {partnershipData?.totalRequiredVideos
                        ? Math.round(
                            (partnershipData.videos.length /
                              partnershipData.totalRequiredVideos) *
                              100,
                          )
                        : 0}
                      %
                    </span>
                  </div>

                  <div className="w-full bg-background rounded-full h-1.5">
                    <div
                      className="bg-primary h-1.5 rounded-full transition-all duration-300"
                      style={{
                        width: `${
                          partnershipData?.totalRequiredVideos
                            ? Math.min(
                                100,
                                (partnershipData.videos.length /
                                  partnershipData.totalRequiredVideos) *
                                  100,
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>

                  <div className="text-xs text-primary/60">
                    {partnershipData?.postsLeft ?? 0} posts left
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg bg-secondary p-4">
                <p className="text-sm text-primary/60">Total Videos</p>
                <p className="text-2xl font-medium text-primary">
                  {partnershipData.videos.length}
                </p>
              </div>
            )}
            <div className="rounded-lg bg-secondary p-4">
              <p className="text-sm text-primary/60">Total Views</p>
              <p className="text-2xl font-medium text-primary">
                {partnershipData.videos
                  .reduce((sum, video) => sum + (video.views || 0), 0)
                  .toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg bg-secondary p-4">
              <p className="text-sm text-primary/60">Total Earnings</p>
              <p className="text-2xl font-medium text-primary">
                {formatCurrency(totalEarnings)}
              </p>
            </div>
          </div>

          {/* Earnings Breakdown */}
          {(earningsFlatFee > 0 ||
            earningsPerVideoBonus > 0 ||
            earningsCPM > 0) && (
            <div className="mt-6">
              <h3 className="text-sm font-medium text-primary mb-3">
                Earnings Breakdown
              </h3>
              <div
                className="grid gap-4"
                style={{
                  gridTemplateColumns: `repeat(${
                    [
                      earningsFlatFee > 0,
                      earningsPerVideoBonus > 0,
                      earningsCPM > 0,
                    ].filter(Boolean).length
                  }, minmax(0, 1fr))`,
                }}
              >
                {earningsFlatFee > 0 && (
                  <div className="rounded-lg border border-border bg-card p-4">
                    <p className="text-sm text-primary/60">Base Payment Fees</p>
                    <p className="text-lg font-medium text-primary">
                      {formatCurrency(earningsFlatFee)}
                    </p>
                  </div>
                )}
                {earningsPerVideoBonus > 0 && (
                  <div className="rounded-lg border border-border bg-card p-4">
                    <p className="text-sm text-primary/60">Per Video Fees</p>
                    <p className="text-lg font-medium text-primary">
                      {formatCurrency(earningsPerVideoBonus)}
                    </p>
                  </div>
                )}
                {earningsCPM > 0 && (
                  <div className="rounded-lg border border-border bg-card p-4">
                    <p className="text-sm text-primary/60">CPM Earnings</p>
                    <p className="text-lg font-medium text-primary">
                      {formatCurrency(earningsCPM)}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Videos Table */}
      <Card>
        <div className="p-6">
          <h2 className="text-lg font-medium text-primary">All Videos</h2>

          {sortedVideos.length === 0 ? (
            <div className="mt-4 text-center py-8">
              <p className="text-primary/60">
                No videos found for this contract
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-border bg-secondary">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-medium text-primary/60">
                      Title
                    </th>
                    <th className="w-16 px-4 py-3 text-center text-sm font-medium text-primary/60">
                      Platform
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-primary/60">
                      Views
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-primary/60">
                      Likes
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-primary/60">
                      Comments
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-primary/60">
                      Earnings
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-medium text-primary/60">
                      Date Posted
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sortedVideos.map((video) => (
                    <tr key={video._id} className="hover:bg-secondary/50">
                      <td className="px-4 py-4">
                        <a
                          href={video.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-primary hover:underline"
                          title={video.title || "Untitled Video"}
                        >
                          {video.title || "Untitled Video"}
                        </a>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex justify-center">
                          <PlatformIcon platform={video.platform ?? ""} />
                        </div>
                      </td>
                      <td className="px-4 py-4 text-right text-sm text-primary">
                        {(video.views || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-4 text-right text-sm text-primary">
                        {(video.likes || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-4 text-right text-sm text-primary">
                        {(video.comments || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-4 text-right text-sm font-medium text-primary">
                        {formatCurrency(video.earnings || 0)}
                      </td>
                      <td className="px-4 py-4 text-right text-sm text-primary">
                        {video.postDate
                          ? formatDate(new Date(video.postDate).toISOString())
                          : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
