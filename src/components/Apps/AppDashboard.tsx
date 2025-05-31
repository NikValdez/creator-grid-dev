import { Doc, Id } from "@cvx/_generated/dataModel";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatNumber } from "@/utils/format";

import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon } from "lucide-react";
import { Route as CreatorProfileRoute } from "@/routes/_app/_auth/creators/$creatorId/index";
import { DateRange } from "react-day-picker";
import PlatformIcon from "../Generic/PlatformIcon";
import StatCard from "../Generic/StatCard";
import { api } from "@cvx/_generated/api";
import { buttonVariants } from "@/components/ui/button-util";
import { cn } from "@/utils/misc";
import { convexQuery } from "@convex-dev/react-query";
import { format } from "date-fns";
import { useAccount } from "@/state/useAccount";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

type Video = Doc<"contractVideos">;
type Creator = {
  _id: Id<"creators">;
  _creationTime: number;
  userId: Id<"users">;
  name?: string;
  totalViews?: number;
  followerCount?: number;
  postCount?: number;
  bio?: string;
};

export default function AppDashboard() {
  const navigate = useNavigate();
  const { appId } = useAccount();
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    to: new Date(),
  });

  const { data: dashboardData } = useQuery(
    convexQuery(api.dashboard.getAppFoundersDashboard, {
      appId,
      startDate: dateRange?.from?.getTime() ?? 0,
      endDate: dateRange?.to?.getTime() ?? 0,
    }),
  );

  const handleCreatorClick = (creatorId: Id<"creators">) => {
    navigate({
      to: CreatorProfileRoute.fullPath,
      params: { creatorId },
    });
  };

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        {/* Stats Section */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatCard
            title="Total to Pay Out"
            value={formatCurrency(dashboardData?.totalToPay ?? 0)}
            subtitle="Pending creator payments"
          />
          <StatCard
            title="Active Creators"
            value={dashboardData?.activeCreators.length.toString() ?? "0"}
            subtitle="Creators promoting your app"
          />
          <StatCard
            title="Total Videos Posted"
            value={dashboardData?.videos.length.toString() ?? "0"}
            subtitle="Videos posted this period"
          />
        </div>

        <Tabs defaultValue="posts" className="w-full">
          <div className="flex items-center justify-between">
            <TabsList>
              <TabsTrigger value="posts">Posts</TabsTrigger>
              <TabsTrigger value="creators">Creators</TabsTrigger>
            </TabsList>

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

          <TabsContent value="posts" className="mt-4">
            <div className="rounded-lg border border-border bg-card">
              <div className="overflow-x-auto">
                {!dashboardData?.videos || dashboardData.videos.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12">
                    <p className="mb-4 text-lg text-primary/60">
                      No content has been posted yet
                    </p>
                    <p className="text-sm text-primary/60">
                      Content from your creators will appear here once they
                      start posting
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
                          Date
                        </th>
                        <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                          Last Updated
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {dashboardData?.videos.map((post: Video) => {
                        const creator = dashboardData.activeCreators.find(
                          (c: Creator) => c._id === post.creatorId,
                        );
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
                {!dashboardData?.activeCreators ||
                dashboardData.activeCreators.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12">
                    <p className="mb-4 text-lg text-primary/60">
                      No active creators yet
                    </p>
                    <p className="text-sm text-primary/60">
                      Partner with creators to start seeing their performance
                      metrics here
                    </p>
                  </div>
                ) : (
                  <table className="w-full">
                    <thead className="border-b border-border bg-secondary">
                      <tr>
                        <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                          Creator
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
                      {dashboardData?.activeCreators.map((creator: Creator) => {
                        const creatorVideos = dashboardData.videos.filter(
                          (video: Video) => video.creatorId === creator._id,
                        );
                        const totalViews = creatorVideos.reduce(
                          (sum: number, video: Video) =>
                            sum + (video.views ?? 0),
                          0,
                        );
                        const totalEarnings = creatorVideos.reduce(
                          (sum: number, video: Video) =>
                            sum + (video.earnings ?? 0),
                          0,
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
                            <td className="px-6 py-4 text-right text-sm text-primary">
                              {formatNumber(totalViews)}
                            </td>
                            <td className="px-6 py-4 text-right text-sm text-primary">
                              {creatorVideos.length}
                            </td>
                            <td className="px-6 py-4 text-right text-sm text-primary">
                              {formatCurrency(totalEarnings)}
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
