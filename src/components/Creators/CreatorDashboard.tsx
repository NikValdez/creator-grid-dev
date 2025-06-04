import { CalendarIcon, Check, Copy, Link, Plus, Target } from "lucide-react";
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
import { Calendar } from "@/components/ui/calendar";
import { ConvexError } from "convex/values";
import { DateRange } from "react-day-picker";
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
          id: Id<"apps">;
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
      (contract) => contract.app.id === selectedApp,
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

const ContentGoalsCard = ({
  dashboardData,
}: {
  dashboardData:
    | {
        videos: Array<{
          _id: Id<"contractVideos">;
          title?: string;
          postDate?: number;
          platform?: string;
          utm?: string;
          earnings?: number;
          contractId: Id<"creatorContracts">;
          appId: Id<"apps">;
        }>;
        earnings: number;
        totalPosts: number;
        activeApps: Array<{
          contract: {
            _id: Id<"creatorContracts">;
            requiredVideoCount?: number;
          };
          app: {
            id: Id<"apps">;
            name: string;
            description: string;
          };
          progress: {
            required: number;
            completed: number;
          };
        }>;
      }
    | undefined;
}) => {
  if (!dashboardData?.activeApps.length) {
    return null;
  }

  // Calculate total progress
  const totalRequired = dashboardData.activeApps.reduce(
    (sum, app) => sum + app.progress.required,
    0,
  );
  const totalCompleted = dashboardData.activeApps.reduce(
    (sum, app) => sum + app.progress.completed,
    0,
  );
  const totalProgress =
    totalRequired > 0 ? (totalCompleted / totalRequired) * 100 : 0;

  const getProgressColor = (progress: number) => {
    if (progress >= 100) return "text-emerald-500";
    if (progress >= 50) return "text-amber-500";
    return "text-red-500";
  };

  const targetIconColor = getProgressColor(totalProgress);

  return (
    <StatCard
      backgroundColor="bg-slate-300 dark:bg-slate-700"
      icon={<Target className={cn("h-5 w-5 ", targetIconColor)} />}
      title="Content Goals"
      value={`${totalCompleted}/${totalRequired} to go`}
      subtitle={
        <div className="mt-2 space-y-2">
          <div className="flex items-center justify-between text-xs text-primary/60 mb-1">
            <span>{totalCompleted} completed</span>
            <span>{totalRequired} total</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className={cn(
                "h-full transition-all duration-500",
                getProgressColor(totalProgress),
              )}
              style={{
                width: `${Math.min(totalProgress, 100)}%`,
                opacity: 0.8,
                backgroundColor:
                  totalProgress >= 100
                    ? "rgb(34 197 94)" // emerald-500
                    : totalProgress >= 50
                      ? "rgb(245 158 11)" // amber-500
                      : "rgb(239 68 68)", // red-500
              }}
            />
          </div>
          <div className="space-y-1 pt-1">
            {dashboardData.activeApps.map((appData) => {
              const progress =
                (appData.progress.completed / appData.progress.required) * 100;
              return (
                <div
                  key={appData.app.id}
                  className="flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <RouterLink
                      to="/partnerships/$partnershipId"
                      params={{ partnershipId: appData.contract._id }}
                      className="text-primary/60 hover:text-primary hover:underline"
                    >
                      {appData.app.name}
                    </RouterLink>
                  </div>
                  <span
                    className={cn("font-medium", getProgressColor(progress))}
                  >
                    {appData.progress.completed}/{appData.progress.required}{" "}
                    videos
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      }
    />
  );
};

export default function CreatorDashboard() {
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    to: new Date(),
  });

  const { data: dashboardData, refetch: refetchDashboardData } = useQuery(
    convexQuery(api.dashboard.getCreatorDashboard, {
      startDate: dateRange?.from?.getTime() ?? 0,
      endDate: dateRange?.to?.getTime() ?? 0,
    }),
  );

  const { data: creatorApps } = useQuery(
    convexQuery(api.dashboard.getCreatorApps, {}),
  );

  const navigate = useNavigate();

  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyToClipboard = async (text: string, postId: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(postId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error("Failed to copy text: ", err);
    }
  };

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        {/* Content Goals Section */}
        <ContentGoalsCard dashboardData={dashboardData} />

        {/* Date Range Section */}
        <div className="flex items-center justify-center">
          <Popover>
            <PopoverTrigger asChild>
              <button
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "flex w-[300px] items-center justify-start gap-2 text-left font-normal",
                  !dateRange && "text-muted-foreground",
                )}
              >
                <CalendarIcon className="h-4 w-4" />
                {dateRange?.from ? (
                  dateRange.to ? (
                    <>
                      {format(dateRange.from, "dd/MM/yy")} -{" "}
                      {format(dateRange.to, "dd/MM/yy")}
                    </>
                  ) : (
                    format(dateRange.from, "dd/MM/yy")
                  )
                ) : (
                  <span>Pick a date</span>
                )}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                initialFocus
                mode="range"
                defaultMonth={dateRange?.from}
                selected={dateRange}
                onSelect={setDateRange}
                numberOfMonths={2}
              />
            </PopoverContent>
          </Popover>
        </div>

        {/* Stats Section */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatCard
            title="Monthly Earnings"
            value={formatCurrency(dashboardData?.earnings ?? 0)}
            subtitle="Total earnings"
          />
          <StatCard
            title="Total Posts"
            value={dashboardData?.totalPosts.toString() ?? "0"}
            subtitle="Content pieces created"
          />
          <StatCard
            title="Active Apps"
            value={dashboardData?.dateRangeActiveApps.length.toString() ?? "0"}
            subtitle="Partnerships running"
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
            <NewPostDialog
              creatorApps={creatorApps}
              creatorContracts={dashboardData?.activeApps}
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
                      Date
                    </th>
                    <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                      Last Updated
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                      UTM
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
                            {
                              dashboardData?.dateRangeActiveApps.find(
                                (app) => app.contract._id === post.contractId,
                              )?.app.name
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
                        <td className="px-6 py-4">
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
                        </td>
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
