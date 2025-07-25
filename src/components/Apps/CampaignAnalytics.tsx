import {
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  LucideIcon,
  TrendingDown,
  TrendingUp,
  Users,
  Video,
} from "lucide-react";

import { Card } from "@/components/ui/card";
import { Id } from "@cvx/_generated/dataModel";
import PlatformIcon from "../Generic/PlatformIcon";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { formatNumber } from "@/utils/format";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

interface CampaignAnalyticsProps {
  campaignId: Id<"campaigns">;
}

// Types for chart components
interface TooltipPayload {
  color: string;
  dataKey: string;
  value: number;
}

interface PieTooltipPayload {
  payload: {
    platform: string;
    views: number;
    percentage: number;
    color: string;
  };
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayload[];
  label?: string;
}

// Types for analytics data structure
interface HistoricalDataEntry {
  date: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  videosWithData: number;
}

interface VideoData {
  _id: string;
  title: string;
  url: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  postDate: number;
  creatorName: string;
  hasAnalyticsData: boolean;
}

// Platform colors matching PlatformIcon.tsx
const PLATFORM_COLORS = {
  youtube: "#ef4444", // red-500
  instagram: "#ec4899", // pink-500
  tiktok: "hsl(var(--foreground))", // Theme-aware: dark in light mode, light in dark mode
  unknown: "#6B7280",
};

// Get TikTok color based on theme
const getTikTokColor = () => {
  if (typeof window !== "undefined") {
    const isDark = document.documentElement.classList.contains("dark");
    return isDark ? "#f5f5dc" : "#374151"; // beige for dark mode, dark grey for light mode
  }
  return "#374151"; // default to dark grey
};

// Custom tooltip component
const CustomTooltip = ({ active, payload, label }: CustomTooltipProps) => {
  if (active && payload && payload.length) {
    // Calculate total for this date
    const total = payload.reduce((sum, entry) => sum + (entry.value || 0), 0);

    return (
      <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-3 dark:bg-gray-800 dark:border-gray-700">
        <p className="font-medium text-gray-900 dark:text-gray-100 mb-2">
          {new Date(label || "").toLocaleDateString()}
        </p>

        {/* Individual platform values */}
        {payload.map((entry: TooltipPayload, index: number) => (
          <div key={index} className="flex items-center gap-2 text-sm mb-1">
            <div
              className="w-3 h-3 rounded-full"
              style={{
                backgroundColor:
                  entry.dataKey === "tiktok" ? getTikTokColor() : entry.color,
              }}
            />
            <PlatformIcon platform={entry.dataKey} />
            <span className="capitalize text-gray-600 dark:text-gray-300">
              {entry.dataKey}:
            </span>
            <span className="font-semibold text-gray-900 dark:text-gray-100">
              {formatNumber(entry.value)}
            </span>
          </div>
        ))}

        {/* Total */}
        <div className="border-t border-gray-200 dark:border-gray-600 mt-2 pt-2">
          <div className="flex items-center gap-2 text-sm">
            <div className="w-3 h-3 rounded-full bg-gray-500" />
            <span className="font-semibold text-gray-600 dark:text-gray-300">
              Total:
            </span>
            <span className="font-bold text-gray-900 dark:text-gray-100">
              {formatNumber(total)}
            </span>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

// Custom pie chart tooltip
const PieTooltip = ({
  active,
  payload,
}: {
  active?: boolean;
  payload?: PieTooltipPayload[];
}) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-3 dark:bg-gray-800 dark:border-gray-700">
        <div className="flex items-center gap-2 text-sm">
          <div
            className="w-3 h-3 rounded-full"
            style={{
              backgroundColor:
                data.platform === "tiktok" ? getTikTokColor() : data.color,
            }}
          />
          <PlatformIcon platform={data.platform} />
          <span className="capitalize text-gray-600 dark:text-gray-300">
            {data.platform}:
          </span>
          <span className="font-semibold text-gray-900 dark:text-gray-100">
            {formatNumber(data.views)} views ({data.percentage}%)
          </span>
        </div>
      </div>
    );
  }
  return null;
};

// Summary stat card component
const StatCard = ({
  title,
  value,
  change,
  icon: Icon,
  subtitle,
}: {
  title: string;
  value: number;
  change?: number;
  icon: LucideIcon;
  subtitle?: string;
}) => {
  const isPositive = change && change > 0;

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-primary/60">{title}</p>
          <div className="flex items-baseline gap-2 mt-1">
            <p className="text-3xl font-bold text-primary">
              {formatNumber(value)}
            </p>
            {change !== undefined && (
              <div
                className={`flex items-center gap-1 ${
                  isPositive
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-red-600 dark:text-red-400"
                }`}
              >
                {isPositive ? (
                  <TrendingUp className="h-4 w-4" />
                ) : (
                  <TrendingDown className="h-4 w-4" />
                )}
                <span className="text-sm font-medium">
                  {Math.abs(change).toFixed(1)}%
                </span>
              </div>
            )}
          </div>
          {subtitle && (
            <p className="text-xs text-primary/50 mt-1">{subtitle}</p>
          )}
        </div>
        <div className="p-3 rounded-full bg-primary/10">
          <Icon className="h-8 w-8 text-primary/70" />
        </div>
      </div>
    </Card>
  );
};

export default function CampaignAnalytics({
  campaignId,
}: CampaignAnalyticsProps) {
  const {
    data: analyticsData,
    isLoading,
    error,
  } = useQuery(
    convexQuery(api.analytics.getCampaignVideoAnalytics, {
      campaignId,
    }),
  );

  // Process data for charts
  const chartData = useMemo(() => {
    if (!analyticsData?.length)
      return { viewsChart: [], videosChart: [], pieChart: [] };

    // Get all unique dates across all platforms
    const allDates = new Set<string>();
    analyticsData.forEach((platform) => {
      platform.historicalData.forEach((entry: HistoricalDataEntry) => {
        allDates.add(entry.date);
      });
    });

    const sortedDates = Array.from(allDates).sort();

    // Create views chart data
    const viewsChart = sortedDates.map((date) => {
      const dataPoint: Record<string, string | number> = { date };

      analyticsData.forEach((platform) => {
        const entry = platform.historicalData.find(
          (h: HistoricalDataEntry) => h.date === date,
        );
        dataPoint[platform.platform] = entry ? entry.views : 0;
      });

      return dataPoint;
    });

    // Create videos posted chart data
    const videosChart = sortedDates.map((date) => {
      const dataPoint: Record<string, string | number> = { date };

      analyticsData.forEach((platform) => {
        const entry = platform.historicalData.find(
          (h: HistoricalDataEntry) => h.date === date,
        );
        dataPoint[platform.platform] = entry ? entry.videosWithData : 0;
      });

      return dataPoint;
    });

    // Create pie chart data - use latest historical data instead of currentViews
    const pieChartData: Array<{
      platform: string;
      views: number;
      percentage: number;
      color: string;
    }> = [];

    let totalHistoricalViews = 0;

    // Calculate total views from latest historical data for each platform
    analyticsData.forEach((platform) => {
      const latestData =
        platform.historicalData[platform.historicalData.length - 1];
      const views = latestData ? latestData.views : 0;
      totalHistoricalViews += views;

      if (views > 0) {
        pieChartData.push({
          platform: platform.platform,
          views: views,
          percentage: 0, // Will calculate after we have total
          color:
            platform.platform === "tiktok"
              ? getTikTokColor()
              : PLATFORM_COLORS[
                  platform.platform as keyof typeof PLATFORM_COLORS
                ] || PLATFORM_COLORS.unknown,
        });
      }
    });

    // Calculate percentages
    const pieChart = pieChartData.map((item) => ({
      ...item,
      percentage:
        totalHistoricalViews > 0
          ? Math.round((item.views / totalHistoricalViews) * 100)
          : 0,
    }));

    return { viewsChart, videosChart, pieChart };
  }, [analyticsData]);

  // Calculate creator stats
  const creatorStats = useMemo(() => {
    if (!analyticsData?.length) {
      return {
        totalCreators: 0,
        creatorsWithVideos: 0,
      };
    }

    // Get unique creator IDs from videos
    const allCreatorIds = new Set<string>();
    const creatorsWithVideos = new Set<string>();

    analyticsData.forEach((platform) => {
      platform.videos.forEach((video: VideoData) => {
        allCreatorIds.add(video.creatorName);
        creatorsWithVideos.add(video.creatorName);
      });
    });

    return {
      totalCreators: allCreatorIds.size,
      creatorsWithVideos: creatorsWithVideos.size,
    };
  }, [analyticsData]);

  if (isLoading) {
    return (
      <div className="w-full">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {[...Array(2)].map((_, i) => (
            <Card key={i} className="p-6 min-h-[140px]">
              <div className="animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-1/2 mb-2"></div>
                <div className="h-8 bg-gray-200 rounded w-3/4"></div>
              </div>
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          {[...Array(3)].map((_, i) => (
            <Card key={i} className="p-6 min-h-[500px]">
              <div className="h-96 bg-gray-100 rounded animate-pulse flex items-center justify-center">
                <div className="text-primary/60">Loading analytics...</div>
              </div>
            </Card>
          ))}
        </div>
        <Card className="p-6 min-h-[500px]">
          <div className="h-96 bg-gray-100 rounded animate-pulse flex items-center justify-center">
            <div className="text-primary/60">Loading analytics...</div>
          </div>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full">
        <Card className="p-6 min-h-[300px]">
          <div className="text-center py-12">
            <div className="text-red-500 mb-2">Error loading analytics</div>
            <p className="text-sm text-primary/60">
              Please try refreshing the page
            </p>
          </div>
        </Card>
      </div>
    );
  }

  if (!analyticsData?.length) {
    return (
      <div className="w-full">
        <Card className="p-6 min-h-[300px]">
          <div className="text-center py-12">
            <Video className="h-12 w-12 text-primary/40 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-primary mb-2">
              No Analytics Data
            </h3>
            <p className="text-sm text-primary/60">
              No videos have been posted yet or analytics data is still being
              collected
            </p>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      {/* Creator Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <StatCard
          title="Total Creators"
          value={creatorStats.totalCreators}
          icon={Users}
          subtitle="signed up to campaign"
        />
        <StatCard
          title="Active Creators"
          value={creatorStats.creatorsWithVideos}
          icon={Video}
          subtitle="with at least 1 video posted"
        />
      </div>

      {/* Main Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Total Views Over Time - Takes 2 columns */}
        <div className="lg:col-span-2">
          <Card className="p-6 min-h-[500px] h-full">
            <div className="mb-6">
              <h3 className="text-lg font-semibold text-primary mb-2">
                Total Views Over Time
              </h3>
              <p className="text-sm text-primary/60">
                Track views across different platforms
              </p>
            </div>

            <div className="h-96">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData.viewsChart}>
                  <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 12 }}
                    tickFormatter={(value) => {
                      const date = new Date(value);
                      return `${date.getMonth() + 1}/${date.getDate()}`;
                    }}
                  />
                  <YAxis
                    tick={{ fontSize: 12 }}
                    tickFormatter={(value) => formatNumber(value)}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend />

                  {analyticsData.map((platform) => (
                    <Line
                      key={platform.platform}
                      type="monotone"
                      dataKey={platform.platform}
                      stroke={
                        platform.platform === "tiktok"
                          ? getTikTokColor()
                          : PLATFORM_COLORS[
                              platform.platform as keyof typeof PLATFORM_COLORS
                            ] || PLATFORM_COLORS.unknown
                      }
                      strokeWidth={3}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                      name={platform.platform.toUpperCase()}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        {/* Views Distribution Pie Chart */}
        <Card className="p-6 min-h-[500px] h-full">
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-primary mb-2">
              Views by Platform
            </h3>
            <p className="text-sm text-primary/60">
              Distribution across platforms
            </p>
          </div>

          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData.pieChart}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={120}
                  paddingAngle={2}
                  dataKey="views"
                >
                  {chartData.pieChart.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip content={<PieTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Legend */}
          <div className="space-y-2 mt-4">
            {chartData.pieChart.map((entry) => (
              <div
                key={entry.platform}
                className="flex items-center justify-between text-sm"
              >
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: entry.color }}
                  />
                  <PlatformIcon platform={entry.platform} />
                  <span className="capitalize">{entry.platform}</span>
                </div>
                <span className="font-medium">{entry.percentage}%</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Videos Posted Over Time */}
      <Card className="p-6 min-h-[500px]">
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-primary mb-2">
            Videos Posted Over Time
          </h3>
          <p className="text-sm text-primary/60">
            Track video publishing activity across platforms
          </p>
        </div>

        <div className="h-96">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData.videosChart}>
              <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 12 }}
                tickFormatter={(value) => {
                  const date = new Date(value);
                  return `${date.getMonth() + 1}/${date.getDate()}`;
                }}
              />
              <YAxis
                tick={{ fontSize: 12 }}
                tickFormatter={(value) => formatNumber(value)}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend />

              {analyticsData.map((platform) => (
                <Line
                  key={platform.platform}
                  type="monotone"
                  dataKey={platform.platform}
                  stroke={
                    platform.platform === "tiktok"
                      ? getTikTokColor()
                      : PLATFORM_COLORS[
                          platform.platform as keyof typeof PLATFORM_COLORS
                        ] || PLATFORM_COLORS.unknown
                  }
                  strokeWidth={3}
                  dot={{ r: 4 }}
                  activeDot={{ r: 6 }}
                  name={platform.platform.toUpperCase()}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
