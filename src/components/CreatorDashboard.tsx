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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { mockApps, mockPosts, mockStats } from "@/data/mockData";

import AppLogo from "./AppLogo";
import { Calendar } from "@/components/ui/calendar";
import { DateRange } from "react-day-picker";
import PlatformIcon from "./PlatformIcon";
import { Link as RouterLink } from "@tanstack/react-router";
import StatCard from "./StatCard";
import { buttonVariants } from "@/components/ui/button-util";
import { cn } from "@/utils/misc.js";
import { format } from "date-fns";
import { useState } from "react";

const NewPostDialog = () => {
  const [url, setUrl] = useState("");
  const [selectedApp, setSelectedApp] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Handle form submission here
  };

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
                {mockApps.map((app) => (
                  <SelectItem
                    key={app.id}
                    value={app.id}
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
              className={buttonVariants({ variant: "default" })}
            >
              Add Post
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

const ContentGoalsCard = () => {
  // Hardcoded data for 5 apps with their video requirements
  const appsProgress = [
    {
      appName: "HealthyFit",
      remaining: 2,
      total: 4,
      progress: 50,
      platforms: ["TikTok", "Instagram"],
      partnershipId: "1",
    },
    {
      appName: "GameStream",
      remaining: 3,
      total: 3,
      progress: 0,
      platforms: ["YouTube", "TikTok"],
      partnershipId: "2",
    },
    {
      appName: "TaskMaster",
      remaining: 1,
      total: 5,
      progress: 80,
      platforms: ["Instagram"],
      partnershipId: "3",
    },
    {
      appName: "PostPro",
      remaining: 4,
      total: 4,
      progress: 0,
      platforms: ["TikTok"],
      partnershipId: "4",
    },
    {
      appName: "FitFlow",
      remaining: 0,
      total: 4,
      progress: 100,
      platforms: ["YouTube", "Instagram"],
      partnershipId: "5",
    },
  ];

  // Calculate total remaining videos
  const totalRemaining = appsProgress.reduce(
    (sum, app) => sum + app.remaining,
    0,
  );
  const totalRequired = appsProgress.reduce((sum, app) => sum + app.total, 0);
  const completedVideos = totalRequired - totalRemaining;
  const totalProgress = (completedVideos / totalRequired) * 100;

  const getProgressColor = (progress: number) => {
    if (progress >= 100) return "text-red-500";
    if (progress >= 50) return "text-amber-500";
    return "text-emerald-500";
  };

  const targetIconColor = getProgressColor(totalProgress);

  return (
    <StatCard
      icon={<Target className={cn("h-5 w-5", targetIconColor)} />}
      title="Content Goals"
      value={`${totalRemaining}/${totalRequired} to go`}
      subtitle={
        <div className="mt-2 space-y-2">
          <div className="flex items-center justify-between text-xs text-primary/60 mb-1">
            <span>{completedVideos} completed</span>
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
                    ? "rgb(239 68 68)" // red-500
                    : totalProgress >= 50
                      ? "rgb(245 158 11)" // amber-500
                      : "rgb(34 197 94)", // emerald-500
              }}
            />
          </div>
          <div className="space-y-1 pt-1">
            {appsProgress.map((app, index) => (
              <div
                key={index}
                className="flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2">
                  <RouterLink
                    to="/partnerships/$partnershipId"
                    params={{ partnershipId: app.partnershipId }}
                    className="text-primary/60 hover:text-primary hover:underline"
                  >
                    {app.appName}
                  </RouterLink>
                  <span className="text-primary/40">
                    ({app.platforms.join(", ")})
                  </span>
                </div>
                <span
                  className={cn("font-medium", getProgressColor(app.progress))}
                >
                  {app.remaining}/{app.total} videos
                </span>
              </div>
            ))}
          </div>
        </div>
      }
    />
  );
};

export default function CreatorDashboard() {
  const [posts, setPosts] = useState(mockPosts);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    to: new Date(),
  });

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(amount);
  };

  const formatNumber = (num: number | undefined) => {
    if (num === undefined || isNaN(num)) return "0";
    return new Intl.NumberFormat("en-US", { notation: "compact" }).format(num);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
  };

  const truncateText = (text: string, length: number = 10) => {
    return text.length > length ? text.substring(0, length) + "..." : text;
  };

  const generateUtmLink = (postId: string) => {
    const post = posts.find((p) => p.id === postId);
    if (!post) return;

    const app = mockApps.find((a) => a.id === post.appId);
    if (!app) return;

    const utmLink = `https://${app.name.toLowerCase().replace(/\s+/g, "")}.app/download?utm_source=${post.platform}&utm_medium=influencer&utm_campaign=${post.title.toLowerCase().replace(/\s+/g, "_")}_${formatDate(post.uploadDate).toLowerCase().replace(/\s+/g, "")}`;

    setPosts(posts.map((p) => (p.id === postId ? { ...p, utmLink } : p)));
  };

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
        {/* Stats Section */}
        <div className="grid gap-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <StatCard
              title="Monthly Earnings"
              value={formatCurrency(mockStats.monthlyEarnings)}
              subtitle="Total earnings this month"
            />
            <StatCard
              title="Total Posts"
              value={mockStats.totalPosts.toString()}
              subtitle="Content pieces created"
            />
            <StatCard
              title="Active Apps"
              value={mockStats.activeApps.toString()}
              subtitle="Partnerships running"
            />
          </div>
          <ContentGoalsCard />
        </div>

        {/* Table Section */}
        <div className="rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between p-6">
            <div className="flex items-center gap-4">
              <h2 className="text-xl font-medium text-primary">
                Content Overview
              </h2>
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
            <NewPostDialog />
          </div>

          <div className="overflow-x-auto">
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
                    Comments
                  </th>
                  <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                    Earnings
                  </th>
                  <th className="px-6 py-3 text-right text-sm font-medium text-primary/60">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                    UTM
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {posts.map((post) => {
                  const app = mockApps.find((a) => a.id === post.appId);
                  return (
                    <tr key={post.id} className="hover:bg-secondary/50">
                      <td className="px-6 py-4">
                        <a
                          href={post.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-primary hover:underline"
                          title={post.title}
                        >
                          {truncateText(post.title)}
                        </a>
                      </td>
                      <td className="px-6 py-4">
                        <RouterLink
                          to="/partnerships/$partnershipId"
                          params={{ partnershipId: post.appId }}
                          className="hover:underline"
                        >
                          <AppLogo appId={post.appId} />
                        </RouterLink>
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
                        {formatNumber(post.bookmarks)}
                      </td>
                      <td className="px-6 py-4 text-right text-sm text-primary">
                        {formatNumber(post.comments)}
                      </td>
                      <td className="px-6 py-4 text-right text-sm font-medium text-primary">
                        {formatCurrency(post.earnings)}
                      </td>
                      <td className="px-6 py-4 text-right text-sm text-primary">
                        {formatDate(post.uploadDate)}
                      </td>
                      <td className="px-6 py-4">
                        {post.utmLink ? (
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-primary/60">
                              {truncateText(post.utmLink)}
                            </span>
                            <button
                              onClick={() =>
                                copyToClipboard(post.utmLink || "", post.id)
                              }
                              className="text-primary/60 hover:text-primary"
                            >
                              {copiedId === post.id ? (
                                <Check className="h-4 w-4" />
                              ) : (
                                <Copy className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => generateUtmLink(post.id)}
                            className={cn(
                              buttonVariants({ variant: "secondary" }),
                              "text-sm",
                            )}
                          >
                            Generate
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
