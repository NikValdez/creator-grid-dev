import { CalendarIcon, Instagram, Youtube } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatNumber } from "@/utils/format";
import { mockAppStats, mockCreators, mockPosts } from "@/data/mockData";

import { Calendar } from "@/components/ui/calendar";
import { Route as CreatorProfileRoute } from "@/routes/_app/_auth/creators/$creatorId/index";
import { DateRange } from "react-day-picker";
import PlatformIcon from "./PlatformIcon";
import StatCard from "./StatCard";
import { buttonVariants } from "@/components/ui/button-util";
import { cn } from "@/utils/misc";
import { format } from "date-fns";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

export default function AppDashboard() {
  const navigate = useNavigate();
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    to: new Date(),
  });

  const handleCreatorClick = (creatorId: string) => {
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
            value={formatCurrency(mockAppStats.totalPayoutAmount)}
            subtitle="Pending creator payments"
          />
          <StatCard
            title="Active Creators"
            value={mockAppStats.activeCreators.toString()}
            subtitle="Creators promoting your app"
          />
          <StatCard
            title="Total Videos Posted"
            value={mockAppStats.totalVideosThisMonth.toString()}
            subtitle="Videos posted this month"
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
                        {format(dateRange.from, "LLL dd, y")} -{" "}
                        {format(dateRange.to, "LLL dd, y")}
                      </>
                    ) : (
                      format(dateRange.from, "LLL dd, y")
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
                        Comments
                      </th>
                      <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                        Payout
                      </th>
                      <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                        Date
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {mockPosts.map((post) => {
                      const creator = mockCreators.find(
                        (c) => c.id === post.creatorId,
                      );
                      return (
                        <tr key={post.id} className="hover:bg-secondary/50">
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
                                creator && handleCreatorClick(creator.id)
                              }
                              className="text-sm text-primary hover:underline"
                            >
                              {creator?.name}
                            </button>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex justify-center">
                              <PlatformIcon platform={post.platform} />
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {formatNumber(post.views)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {formatNumber(post.likes)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {formatNumber(post.comments)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm font-medium text-primary">
                            {formatCurrency(post.earnings)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {new Date(post.uploadDate).toLocaleDateString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="creators" className="mt-4">
            <div className="rounded-lg border border-border bg-card">
              <div className="overflow-x-auto">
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
                        Followers
                      </th>
                      <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                        Posts
                      </th>
                      <th className="px-6 py-3 text-center text-sm font-medium text-primary/60">
                        Social Links
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {mockCreators.map((creator) => (
                      <tr
                        key={creator.id}
                        className="cursor-pointer hover:bg-secondary/50"
                        onClick={() => handleCreatorClick(creator.id)}
                      >
                        <td className="px-6 py-4">
                          <span className="text-sm font-medium text-primary">
                            {creator.name}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right text-sm text-primary">
                          {formatNumber(creator.totalViews)}
                        </td>
                        <td className="px-6 py-4 text-right text-sm text-primary">
                          {formatNumber(creator.followerCount)}
                        </td>
                        <td className="px-6 py-4 text-right text-sm text-primary">
                          {creator.postCount}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex justify-center gap-3">
                            {creator.socialLinks.youtube && (
                              <a
                                href={creator.socialLinks.youtube}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary/60 hover:text-primary"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Youtube className="h-4 w-4" />
                              </a>
                            )}
                            {creator.socialLinks.instagram && (
                              <a
                                href={creator.socialLinks.instagram}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary/60 hover:text-primary"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Instagram className="h-4 w-4" />
                              </a>
                            )}
                            {creator.socialLinks.tiktok && (
                              <a
                                href={creator.socialLinks.tiktok}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary/60 hover:text-primary"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <PlatformIcon platform="tiktok" />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
