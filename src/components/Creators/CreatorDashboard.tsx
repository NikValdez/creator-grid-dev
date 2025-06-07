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
import { Link, Plus } from "lucide-react";
import { Link as RouterLink, useNavigate } from "@tanstack/react-router";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatCurrency, formatNumber, truncateText } from "@/utils/format";

import { Button } from "@/components/ui/button";
import { ConvexError } from "convex/values";
import { Route as DiscoverPartnershipsRoute } from "@/routes/_app/_auth/dashboard/_layout.partnerships.index";
import PlatformIcon from "@/components/Generic/PlatformIcon";
import StatCard from "@/components/Generic/StatCard";
import { api } from "@cvx/_generated/api";
import { buttonVariants } from "@/components/ui/button-util";
import { cn } from "@/utils/misc.js";
import { convexQuery } from "@convex-dev/react-query";
import { format } from "date-fns";
import { useAction } from "convex/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useToast } from "@/components/ui/use-toast";

const NewPostDialog = ({
  creatorApps,
  creatorContracts,
  refetchDashboardData,
}: {
  creatorApps: Partial<Doc<"apps">>[] | undefined;
  creatorContracts:
    | Array<{
        contract: {
          _id: Id<"creatorContracts">;
          appId: Id<"apps">;
        };
        app: {
          _id: Id<"apps">;
          name: string;
        };
      }>
    | undefined;
  refetchDashboardData: () => void;
}) => {
  const { toast } = useToast();
  const [url, setUrl] = useState("");
  const [selectedApp, setSelectedApp] = useState("");
  const createPost = useAction(api.videos.addPartnershipVideo);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp || !url) return;

    const contract = creatorContracts?.find(
      (contract) => contract.app._id === selectedApp,
    );

    if (!contract) {
      console.error("No contract found for selected app");
      return;
    }

    try {
      await createPost({
        url,
        contractId: contract.contract._id as Id<"creatorContracts">,
      });

      // Reset form
      setUrl("");
      setSelectedApp("");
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
    }
  };

  if (creatorApps?.length === 0) {
    return (
      <button
        className={cn(
          buttonVariants({ variant: "default" }),
          "flex items-center gap-2 cursor-not-allowed opacity-50",
        )}
        disabled
        title="You need to have at least one app to create a post"
      >
        <Plus className="h-4 w-4" />
        Add New Post
      </button>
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
            Add details about your new content post.
          </DialogDescription>
        </DialogHeader>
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

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-primary">App</label>
            <Select value={selectedApp} onValueChange={setSelectedApp}>
              <SelectTrigger>
                <SelectValue placeholder="Select an app" />
              </SelectTrigger>
              <SelectContent>
                {creatorApps?.map((app) => (
                  <SelectItem
                    key={app._id}
                    value={app._id as Id<"apps">}
                    className="hover:bg-primary/10"
                  >
                    {app.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="mt-4">
            <button
              type="submit"
              disabled={!selectedApp || !url}
              className={cn(
                buttonVariants({ variant: "default" }),
                (!selectedApp || !url) && "opacity-50 cursor-not-allowed",
              )}
            >
              Add Post
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default function CreatorDashboard() {
  const { data: creatorApps } = useQuery(
    convexQuery(api.dashboard.getCreatorApps, {}),
  );

  // Add state to track selected app
  const [selectedAppId, setSelectedAppId] = useState<string>("");

  // Set default selected app when creatorApps loads
  const effectiveSelectedApp = selectedAppId || creatorApps?.[0]?._id || "";
  const selectedApp = creatorApps?.find(
    (app) => app._id === effectiveSelectedApp,
  );

  const { data: dashboardData, refetch: refetchDashboardData } = useQuery(
    convexQuery(api.dashboard.getCreatorDashboard, {
      contractId: selectedApp?.contract._id,
    }),
  );

  const navigate = useNavigate();

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        {/* Content Goals Section */}
        {/* <ContentGoalsCard dashboardData={dashboardData} /> */}

        {/* Stats Section */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatCard
            title="Earnings"
            value={formatCurrency(
              (dashboardData?.earningsFlatFee ?? 0) +
                (dashboardData?.earningsPerVideoBonus ?? 0) +
                (dashboardData?.earningsCPM ?? 0),
            )}
            subtitle=""
            logo={selectedApp?.logo}
          />
          {dashboardData?.postsLeft !== null &&
          dashboardData?.postsLeft !== undefined ? (
            <div className="rounded-lg border border-border bg-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-primary/60">
                  Content Progress
                </h3>
                {selectedApp?.logo && (
                  <img
                    src={selectedApp.logo}
                    alt={selectedApp.name}
                    className="h-6 w-6 rounded-full"
                  />
                )}
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-bold text-primary">
                    {dashboardData?.videos.length ?? 0} of{" "}
                    {dashboardData?.totalRequiredVideos ?? 0}
                  </span>
                  <span className="text-sm text-primary/60">
                    {dashboardData?.totalRequiredVideos
                      ? Math.round(
                          ((dashboardData?.videos.length ?? 0) /
                            dashboardData.totalRequiredVideos) *
                            100,
                        )
                      : 0}
                    %
                  </span>
                </div>

                <div className="w-full bg-secondary rounded-full h-2">
                  <div
                    className="bg-primary h-2 rounded-full transition-all duration-300"
                    style={{
                      width: `${
                        dashboardData?.totalRequiredVideos
                          ? Math.min(
                              100,
                              ((dashboardData?.videos.length ?? 0) /
                                dashboardData.totalRequiredVideos) *
                                100,
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-sm text-primary/60">
                  <span>Posts completed</span>
                  <span>{dashboardData?.postsLeft ?? 0} posts left</span>
                </div>
              </div>
            </div>
          ) : (
            <StatCard
              title="Total Posts"
              value={dashboardData?.videos.length.toString() ?? "0"}
              subtitle=""
              logo={selectedApp?.logo}
            />
          )}
          <StatCard
            title="Days Left Until Contract Ends"
            value={dashboardData?.daysLeftUntilContractEnds?.toString() ?? "0"}
            subtitle=""
            logo={selectedApp?.logo}
          />
        </div>

        {/* Table Section */}
        <div className="rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between p-6">
            <div className="flex items-center gap-4">
              <h2 className="text-xl font-medium text-primary">
                Content Overview
              </h2>
            </div>
            {creatorApps && creatorApps.length > 0 && (
              <div className="flex items-center justify-center">
                <Select
                  value={effectiveSelectedApp}
                  onValueChange={setSelectedAppId}
                >
                  <SelectTrigger className="w-[300px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {creatorApps.map((app) => (
                      <SelectItem key={app._id} value={app._id}>
                        <div className="flex items-center gap-2">
                          <img
                            src={app.logo}
                            alt={app.name}
                            className="h-6 w-6 rounded-full"
                          />
                          <span>{app.name}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <NewPostDialog
              creatorApps={creatorApps}
              creatorContracts={creatorApps?.map((app) => ({
                contract: app.contract,
                app: app,
              }))}
              refetchDashboardData={refetchDashboardData}
            />
          </div>

          <div className="overflow-x-auto">
            {dashboardData?.videos.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12">
                <p className="mb-4 text-lg text-primary/60">
                  {creatorApps?.length === 0
                    ? `No existing app partnerships.`
                    : "No posts yet, start tracking your content"}
                </p>
                {creatorApps?.length === 0 && (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      navigate({ to: DiscoverPartnershipsRoute.fullPath })
                    }
                  >
                    Discover apps
                  </Button>
                )}
              </div>
            ) : (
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
                    {/* <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                      UTM
                    </th> */}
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
                            {
                              creatorApps?.find((app) => app._id === post.appId)
                                ?.name
                            }
                          </RouterLink>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex justify-center">
                            <PlatformIcon platform={post.platform ?? ""} />
                          </div>
                        </td>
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
                          {formatCurrency(post.earnings || 0)}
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
                        {/* <td className="px-6 py-4">
                          {post.utm ? (
                            <div className="flex items-center gap-2">
                              <span className="text-sm text-primary/60">
                                {truncateText(post.utm)}
                              </span>
                              <button
                                onClick={() =>
                                  copyToClipboard(post.utm || "", post._id)
                                }
                                className="text-primary/60 hover:text-primary"
                              >
                                {copiedId === post._id ? (
                                  <Check className="h-4 w-4" />
                                ) : (
                                  <Copy className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          ) : null}
                        </td> */}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
