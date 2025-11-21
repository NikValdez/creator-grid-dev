import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  Eye,
  Info,
  Plus,
  Search,
  Users,
  Video,
  X,
} from "lucide-react";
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
import { Doc, Id } from "@cvx/_generated/dataModel";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TooltipProvider, Tooltip as UITooltip } from "@/components/ui/tooltip";
import { formatCurrency, formatNumber, truncateText } from "@/utils/format";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PlatformIcon from "@/components/Generic/PlatformIcon";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TEAM_USER_IDS } from "@/constants/userIds";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { format } from "date-fns";
import { useQuery } from "@tanstack/react-query";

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

type Video = Doc<"contractVideos"> & {
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  bookmarks?: number;
  earnings?: number;
};

export const Route = createFileRoute("/superadmin-dashboard")({
  component: SuperAdminDashboard,
});

type FilterMode = "campaigns" | "creators" | "tags";

function SuperAdminDashboard() {
  const [filterMode, setFilterMode] = useState<FilterMode>("campaigns");
  const [selectedCampaignIds, setSelectedCampaignIds] = useState<
    Set<Id<"campaigns">>
  >(new Set());
  const [selectedCreatorIds, setSelectedCreatorIds] = useState<
    Set<Id<"creators">>
  >(new Set());
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [creatorSearchQuery, setCreatorSearchQuery] = useState("");
  const [dateRange, setDateRange] = useState<{
    startDate: string;
    endDate: string;
  }>({
    startDate: "",
    endDate: "",
  });
  const [showAllCampaigns, setShowAllCampaigns] = useState(false);
  const [showAllCreators, setShowAllCreators] = useState(false);
  const [showAllTags, setShowAllTags] = useState(false);
  const [videoProjectSortColumn, setVideoProjectSortColumn] = useState<
    | "creatorName"
    | "totalProjects"
    | "teamReviewing"
    | "brandReviewing"
    | "needsCreatorReview"
    | "published"
    | null
  >(null);
  const [videoProjectSortDirection, setVideoProjectSortDirection] = useState<
    "asc" | "desc"
  >("asc");
  const [expandedCreatorIds, setExpandedCreatorIds] = useState<
    Set<Id<"creators">>
  >(new Set());

  // Check if user is authenticated and is a team member
  const { data: user, isLoading: isUserLoading } = useQuery({
    ...convexQuery(api.app.getCurrentUser, {}),
  });

  const isTeamMember = user ? TEAM_USER_IDS.includes(user._id) : false;

  // Debug logs
  useEffect(() => {
    console.log("[SuperAdminDashboard] User state:", {
      isUserLoading,
      userId: user?._id,
      isTeamMember,
    });
  }, [isUserLoading, user?._id, isTeamMember]);

  // Get all campaigns for team members
  const {
    data: allCampaigns,
    isLoading: isCampaignsLoading,
    isError: isCampaignsError,
  } = useQuery({
    ...convexQuery(api.campaigns.getAllCampaignsForTeam, {}),
    enabled: isTeamMember,
  });

  // Debug logs for campaigns
  useEffect(() => {
    console.log("[SuperAdminDashboard] Campaigns state:", {
      isCampaignsLoading,
      isCampaignsError,
      campaignsCount: allCampaigns?.length ?? 0,
      enabled: isTeamMember,
    });
  }, [
    isCampaignsLoading,
    isCampaignsError,
    allCampaigns?.length,
    isTeamMember,
  ]);

  // Get creators for search (only when in creators mode)
  const { data: allCreators, isLoading: isCreatorsLoading } = useQuery({
    ...convexQuery(api.creators.getAllCreatorsForTeam, {
      searchQuery: creatorSearchQuery || undefined,
    }),
    enabled: isTeamMember && filterMode === "creators",
  });

  // Available tags
  const availableTags = ["UGC Accelerator", "Creator Partner", "CiR"];

  // Set first campaign as default when campaigns load
  useEffect(() => {
    console.log("[SuperAdminDashboard] Campaign selection useEffect:", {
      filterMode,
      campaignsCount: allCampaigns?.length ?? 0,
      selectedCampaignIdsSize: selectedCampaignIds.size,
      isCampaignsLoading,
      showAllCampaigns,
    });

    if (
      filterMode === "campaigns" &&
      allCampaigns &&
      allCampaigns.length > 0 &&
      selectedCampaignIds.size === 0 &&
      !isCampaignsLoading &&
      !showAllCampaigns
    ) {
      console.log(
        "[SuperAdminDashboard] Setting default campaign:",
        allCampaigns[0]._id,
      );
      setSelectedCampaignIds(new Set([allCampaigns[0]._id]));
    }
  }, [
    filterMode,
    allCampaigns,
    selectedCampaignIds.size,
    isCampaignsLoading,
    showAllCampaigns,
  ]);

  // Set first creator as default when creators load and filter mode is creators
  useEffect(() => {
    if (
      filterMode === "creators" &&
      allCreators &&
      allCreators.length > 0 &&
      selectedCreatorIds.size === 0 &&
      !isCreatorsLoading
    ) {
      setSelectedCreatorIds(new Set([allCreators[0]._id]));
    }
  }, [filterMode, allCreators, selectedCreatorIds.size, isCreatorsLoading]);

  // Set first tag as default when filter mode is tags
  useEffect(() => {
    if (
      filterMode === "tags" &&
      availableTags.length > 0 &&
      selectedTags.size === 0
    ) {
      setSelectedTags(new Set([availableTags[0]]));
    }
  }, [filterMode, availableTags, selectedTags.size]);

  // Convert Sets to arrays for queries
  // If "All" is selected, pass empty array (backend will handle it)
  const campaignIdsArray = showAllCampaigns
    ? []
    : Array.from(selectedCampaignIds);
  const creatorIdsArray = showAllCreators ? [] : Array.from(selectedCreatorIds);
  const tagsArray = showAllTags ? [] : Array.from(selectedTags);

  // Prepare dateRange for queries (convert to timestamps if provided)
  const dateRangeForQuery = useMemo(() => {
    if (dateRange.startDate && dateRange.endDate) {
      const startTimestamp = new Date(dateRange.startDate).getTime();
      const endTimestamp = new Date(dateRange.endDate + "T23:59:59").getTime(); // End of day
      return {
        startDate: startTimestamp,
        endDate: endTimestamp,
      };
    }
    return undefined;
  }, [dateRange]);

  // Handler to add a campaign
  const handleAddCampaign = (campaignId: Id<"campaigns">) => {
    setSelectedCampaignIds((prev) => {
      const newSet = new Set(prev);
      newSet.add(campaignId);
      return newSet;
    });
    setIsPopoverOpen(false);
  };

  // Handler to remove a campaign
  const handleRemoveCampaign = (campaignId: Id<"campaigns">) => {
    setSelectedCampaignIds((prev) => {
      const newSet = new Set(prev);
      newSet.delete(campaignId);
      return newSet;
    });
  };

  // Handler to add a creator
  const handleAddCreator = (creatorId: Id<"creators">) => {
    setSelectedCreatorIds((prev) => {
      const newSet = new Set(prev);
      newSet.add(creatorId);
      return newSet;
    });
    setCreatorSearchQuery("");
  };

  // Handler to remove a creator
  const handleRemoveCreator = (creatorId: Id<"creators">) => {
    setSelectedCreatorIds((prev) => {
      const newSet = new Set(prev);
      newSet.delete(creatorId);
      return newSet;
    });
  };

  // Handler to toggle a tag
  const handleToggleTag = (tag: string) => {
    setSelectedTags((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(tag)) {
        newSet.delete(tag);
      } else {
        newSet.add(tag);
      }
      return newSet;
    });
  };

  // Get campaigns that are not yet selected
  const availableCampaigns =
    allCampaigns?.filter(
      (campaign) => !selectedCampaignIds.has(campaign._id),
    ) ?? [];

  // Get creators that are not yet selected
  const availableCreators =
    allCreators?.filter((creator) => !selectedCreatorIds.has(creator._id)) ??
    [];

  // Get selected creators for display
  const selectedCreators =
    allCreators?.filter((creator) => selectedCreatorIds.has(creator._id)) ?? [];

  // Conditional data queries based on filter mode
  const campaignQueryEnabled =
    filterMode === "campaigns" &&
    (showAllCampaigns || campaignIdsArray.length > 0) &&
    isTeamMember;

  const {
    data: campaignData,
    isLoading: isCampaignDataLoading,
    isError: isCampaignDataError,
  } = useQuery({
    ...convexQuery(api.dashboard.getApprovedVideosForCampaigns, {
      campaignIds: campaignIdsArray,
      dateRange: dateRangeForQuery,
    }),
    enabled: campaignQueryEnabled,
  });

  const creatorQueryEnabled =
    filterMode === "creators" &&
    (showAllCreators || creatorIdsArray.length > 0) &&
    isTeamMember;

  const {
    data: creatorData,
    isLoading: isCreatorDataLoading,
    isError: isCreatorDataError,
  } = useQuery({
    ...convexQuery(api.dashboard.getApprovedVideosForCreators, {
      creatorIds: creatorIdsArray,
      dateRange: dateRangeForQuery,
    }),
    enabled: creatorQueryEnabled,
  });

  const tagQueryEnabled =
    filterMode === "tags" &&
    (showAllTags || tagsArray.length > 0) &&
    isTeamMember;

  const {
    data: tagData,
    isLoading: isTagDataLoading,
    isError: isTagDataError,
  } = useQuery({
    ...convexQuery(api.dashboard.getApprovedVideosForTags, {
      tags: tagsArray,
      dateRange: dateRangeForQuery,
    }),
    enabled: tagQueryEnabled,
  });

  // Debug logs for data queries
  useEffect(() => {
    console.log("[SuperAdminDashboard] Data queries state:", {
      filterMode,
      campaignQueryEnabled,
      isCampaignDataLoading,
      isCampaignDataError,
      campaignDataVideosCount: campaignData?.videos?.length ?? 0,
      creatorQueryEnabled,
      isCreatorDataLoading,
      isCreatorDataError,
      creatorDataVideosCount: creatorData?.videos?.length ?? 0,
      tagQueryEnabled,
      isTagDataLoading,
      isTagDataError,
      tagDataVideosCount: tagData?.videos?.length ?? 0,
      campaignIdsArrayLength: campaignIdsArray.length,
      creatorIdsArrayLength: creatorIdsArray.length,
      tagsArrayLength: tagsArray.length,
      showAllCampaigns,
      showAllCreators,
      showAllTags,
    });
  }, [
    filterMode,
    campaignQueryEnabled,
    isCampaignDataLoading,
    isCampaignDataError,
    campaignData?.videos?.length,
    creatorQueryEnabled,
    isCreatorDataLoading,
    isCreatorDataError,
    creatorData?.videos?.length,
    tagQueryEnabled,
    isTagDataLoading,
    isTagDataError,
    tagData?.videos?.length,
    campaignIdsArray.length,
    creatorIdsArray.length,
    tagsArray.length,
    showAllCampaigns,
    showAllCreators,
    showAllTags,
  ]);

  // Use the appropriate data based on filter mode
  const data =
    filterMode === "campaigns"
      ? campaignData
      : filterMode === "creators"
        ? creatorData
        : tagData;
  const isLoading =
    filterMode === "campaigns"
      ? isCampaignDataLoading
      : filterMode === "creators"
        ? isCreatorDataLoading
        : isTagDataLoading;
  const isDataError =
    filterMode === "campaigns"
      ? isCampaignDataError
      : filterMode === "creators"
        ? isCreatorDataError
        : isTagDataError;

  // Debug log for computed data state
  useEffect(() => {
    console.log("[SuperAdminDashboard] Computed data state:", {
      filterMode,
      hasData: !!data,
      dataVideosCount: data?.videos?.length ?? 0,
      isLoading,
      isDataError,
      isCampaignsLoading,
    });
  }, [filterMode, data, isLoading, isDataError, isCampaignsLoading]);

  // Conditional analytics queries based on filter mode
  const { data: campaignAnalytics, isLoading: isCampaignAnalyticsLoading } =
    useQuery({
      ...convexQuery(api.analytics.getMultipleCampaignsVideoAnalytics, {
        campaignIds: campaignIdsArray,
        dateRange: dateRangeForQuery,
      }),
      enabled:
        filterMode === "campaigns" &&
        (showAllCampaigns || campaignIdsArray.length > 0) &&
        isTeamMember,
    });

  const { data: creatorAnalytics, isLoading: isCreatorAnalyticsLoading } =
    useQuery({
      ...convexQuery(api.analytics.getCreatorsVideoAnalytics, {
        creatorIds: creatorIdsArray,
        dateRange: dateRangeForQuery,
      }),
      enabled:
        filterMode === "creators" &&
        (showAllCreators || creatorIdsArray.length > 0) &&
        isTeamMember,
    });

  const { data: tagAnalytics, isLoading: isTagAnalyticsLoading } = useQuery({
    ...convexQuery(api.analytics.getTagsVideoAnalytics, {
      tags: tagsArray,
      dateRange: dateRangeForQuery,
    }),
    enabled:
      filterMode === "tags" &&
      (showAllTags || tagsArray.length > 0) &&
      isTeamMember,
  });

  // Use the appropriate analytics data
  const analyticsData =
    filterMode === "campaigns"
      ? campaignAnalytics
      : filterMode === "creators"
        ? creatorAnalytics
        : tagAnalytics;
  const isAnalyticsLoading =
    filterMode === "campaigns"
      ? isCampaignAnalyticsLoading
      : filterMode === "creators"
        ? isCreatorAnalyticsLoading
        : isTagAnalyticsLoading;

  // Conditional leaderboard queries
  const { data: campaignLeaderboard, isLoading: isCampaignLeaderboardLoading } =
    useQuery({
      ...convexQuery(api.analytics.getMultipleCampaignsLeaderboard, {
        campaignIds: campaignIdsArray,
        limit: 20,
        dateRange: dateRangeForQuery,
      }),
      enabled:
        filterMode === "campaigns" &&
        (showAllCampaigns || campaignIdsArray.length > 0) &&
        isTeamMember,
    });

  const { data: creatorLeaderboard, isLoading: isCreatorLeaderboardLoading } =
    useQuery({
      ...convexQuery(api.analytics.getCreatorsLeaderboard, {
        creatorIds: creatorIdsArray,
        limit: 20,
        dateRange: dateRangeForQuery,
      }),
      enabled:
        filterMode === "creators" &&
        (showAllCreators || creatorIdsArray.length > 0) &&
        isTeamMember,
    });

  const { data: tagLeaderboard, isLoading: isTagLeaderboardLoading } = useQuery(
    {
      ...convexQuery(api.analytics.getTagsLeaderboard, {
        tags: tagsArray,
        limit: 20,
        dateRange: dateRangeForQuery,
      }),
      enabled:
        filterMode === "tags" &&
        (showAllTags || tagsArray.length > 0) &&
        isTeamMember,
    },
  );

  const leaderboardData =
    filterMode === "campaigns"
      ? campaignLeaderboard
      : filterMode === "creators"
        ? creatorLeaderboard
        : tagLeaderboard;
  const isLeaderboardLoading =
    filterMode === "campaigns"
      ? isCampaignLeaderboardLoading
      : filterMode === "creators"
        ? isCreatorLeaderboardLoading
        : isTagLeaderboardLoading;

  // Conditional top videos queries
  const { data: campaignTopVideos, isLoading: isCampaignTopVideosLoading } =
    useQuery({
      ...convexQuery(api.analytics.getMultipleCampaignsTopVideos, {
        campaignIds: campaignIdsArray,
        limit: 5,
        dateRange: dateRangeForQuery,
      }),
      enabled:
        filterMode === "campaigns" &&
        (showAllCampaigns || campaignIdsArray.length > 0) &&
        isTeamMember,
    });

  const { data: creatorTopVideos, isLoading: isCreatorTopVideosLoading } =
    useQuery({
      ...convexQuery(api.analytics.getCreatorsTopVideos, {
        creatorIds: creatorIdsArray,
        limit: 5,
        dateRange: dateRangeForQuery,
      }),
      enabled:
        filterMode === "creators" &&
        (showAllCreators || creatorIdsArray.length > 0) &&
        isTeamMember,
    });

  const { data: tagTopVideos, isLoading: isTagTopVideosLoading } = useQuery({
    ...convexQuery(api.analytics.getTagsTopVideos, {
      tags: tagsArray,
      limit: 5,
      dateRange: dateRangeForQuery,
    }),
    enabled:
      filterMode === "tags" &&
      (showAllTags || tagsArray.length > 0) &&
      isTeamMember,
  });

  const topVideosData =
    filterMode === "campaigns"
      ? campaignTopVideos
      : filterMode === "creators"
        ? creatorTopVideos
        : tagTopVideos;
  const isTopVideosLoading =
    filterMode === "campaigns"
      ? isCampaignTopVideosLoading
      : filterMode === "creators"
        ? isCreatorTopVideosLoading
        : isTagTopVideosLoading;

  // Video project stats queries
  const {
    data: campaignVideoProjectStats,
    isLoading: isCampaignVideoProjectStatsLoading,
  } = useQuery({
    ...convexQuery(api.dashboard.getCampaignsVideoProjectStats, {
      campaignIds: campaignIdsArray,
    }),
    enabled:
      filterMode === "campaigns" &&
      (showAllCampaigns || campaignIdsArray.length > 0) &&
      isTeamMember,
  });

  const {
    data: creatorVideoProjectStats,
    isLoading: isCreatorVideoProjectStatsLoading,
  } = useQuery({
    ...convexQuery(api.dashboard.getCreatorVideoProjectStats, {
      creatorIds: creatorIdsArray,
    }),
    enabled:
      filterMode === "creators" && creatorIdsArray.length > 0 && isTeamMember,
  });

  const {
    data: tagsVideoProjectStats,
    isLoading: isTagsVideoProjectStatsLoading,
  } = useQuery({
    ...convexQuery(api.dashboard.getTagsVideoProjectStats, {
      tags: tagsArray,
    }),
    enabled: filterMode === "tags" && tagsArray.length > 0 && isTeamMember,
  });

  const videoProjectStatsData =
    filterMode === "campaigns"
      ? campaignVideoProjectStats
      : filterMode === "creators"
        ? creatorVideoProjectStats
        : tagsVideoProjectStats;
  const isVideoProjectStatsLoading =
    filterMode === "campaigns"
      ? isCampaignVideoProjectStatsLoading
      : filterMode === "creators"
        ? isCreatorVideoProjectStatsLoading
        : isTagsVideoProjectStatsLoading;

  const dashboardTitle = useMemo(() => {
    return "Super Admin Dashboard";
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined" && dashboardTitle) {
      document.title = dashboardTitle;
    }
  }, [dashboardTitle]);

  // Process data for charts - must be called before early returns
  const chartData = useMemo(() => {
    if (!analyticsData?.platforms?.length)
      return { viewsChart: [], videosChart: [], pieChart: [] };

    // Get all unique dates across all platforms
    const allDates = new Set<string>();
    analyticsData.platforms.forEach((platform) => {
      platform.historicalData.forEach((entry: HistoricalDataEntry) => {
        allDates.add(entry.date);
      });
    });

    const sortedDates = Array.from(allDates).sort();

    // Create views chart data
    const viewsChart = sortedDates.map((date) => {
      const dataPoint: Record<string, string | number> = { date };

      analyticsData.platforms.forEach((platform) => {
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

      analyticsData.platforms.forEach((platform) => {
        const entry = platform.historicalData.find(
          (h: HistoricalDataEntry) => h.date === date,
        );
        dataPoint[platform.platform] = entry ? entry.videosWithData : 0;
      });

      return dataPoint;
    });

    // Create pie chart data - use latest historical data
    const pieChartData: Array<{
      platform: string;
      views: number;
      percentage: number;
      color: string;
    }> = [];

    let totalHistoricalViews = 0;

    // Calculate total views from latest historical data for each platform
    analyticsData.platforms.forEach((platform) => {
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

  const hasVideoAnalytics = (analyticsData?.platforms?.length ?? 0) > 0;

  // Check if we have any selections based on filter mode
  const hasSelections =
    filterMode === "campaigns"
      ? showAllCampaigns || campaignIdsArray.length > 0
      : filterMode === "creators"
        ? showAllCreators || creatorIdsArray.length > 0
        : showAllTags || tagsArray.length > 0;

  // Debug log for render decisions
  console.log("[SuperAdminDashboard] Render decision:", {
    isUserLoading,
    hasUser: !!user,
    isTeamMember,
    isCampaignsError,
    isDataError,
    isLoading,
    isCampaignsLoading,
    hasSelections,
    hasData: !!data,
    filterMode,
    campaignIdsArrayLength: campaignIdsArray.length,
    creatorIdsArrayLength: creatorIdsArray.length,
    tagsArrayLength: tagsArray.length,
    showAllCampaigns,
    showAllCreators,
    showAllTags,
    allCampaignsLength: allCampaigns?.length ?? 0,
  });

  // Early returns after all hooks
  if (isUserLoading) {
    console.log("[SuperAdminDashboard] Rendering: User loading");
    return (
      <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
        <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col items-center justify-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-primary/60">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user || !isTeamMember) {
    console.log("[SuperAdminDashboard] Rendering: Access denied", {
      hasUser: !!user,
      isTeamMember,
    });
    return (
      <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
        <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col items-center justify-center gap-4">
          <p className="text-lg text-primary/60">Access Denied</p>
          <p className="text-sm text-primary/60">
            You must be a team member to view this dashboard.
          </p>
        </div>
      </div>
    );
  }

  // Show error state if queries fail
  if (isCampaignsError || isDataError) {
    console.log("[SuperAdminDashboard] Rendering: Error state", {
      isCampaignsError,
      isDataError,
    });
    return (
      <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
        <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col items-center justify-center gap-4">
          <p className="text-lg text-primary/60">Error loading dashboard</p>
          <p className="text-sm text-primary/60">
            {isCampaignsError
              ? "Failed to load campaigns. Please refresh the page."
              : "Failed to load dashboard data. Please refresh the page."}
          </p>
        </div>
      </div>
    );
  }

  // Show loading state only if we're actually loading and have selections
  // If we don't have selections yet, show the selection message instead
  if ((isLoading || isCampaignsLoading) && hasSelections) {
    console.log("[SuperAdminDashboard] Rendering: Loading state", {
      isLoading,
      isCampaignsLoading,
      hasSelections,
    });
    return (
      <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
        <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col items-center justify-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-primary/60">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  // Show message if no campaigns/creators/tags available
  if (
    filterMode === "campaigns" &&
    !isCampaignsLoading &&
    allCampaigns &&
    allCampaigns.length === 0
  ) {
    console.log("[SuperAdminDashboard] Rendering: No campaigns found");
    return (
      <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
        <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col items-center justify-center gap-4">
          <p className="text-lg text-primary/60">No campaigns found</p>
          <p className="text-sm text-primary/60">
            There are no campaigns available to view.
          </p>
        </div>
      </div>
    );
  }

  if (!data || !hasSelections) {
    console.log("[SuperAdminDashboard] Rendering: No selections", {
      hasData: !!data,
      hasSelections,
      filterMode,
    });
    return (
      <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
        <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col items-center justify-center gap-4">
          <p className="text-lg text-primary/60">
            {filterMode === "campaigns"
              ? "No campaigns selected"
              : filterMode === "creators"
                ? "No creators selected"
                : "No tags selected"}
          </p>
          <p className="text-sm text-primary/60">
            {filterMode === "campaigns"
              ? "Please select at least one campaign to view the dashboard."
              : filterMode === "creators"
                ? "Please select at least one creator to view the dashboard."
                : "Please select at least one tag to view the dashboard."}
          </p>
        </div>
      </div>
    );
  }

  console.log("[SuperAdminDashboard] Rendering: Dashboard content", {
    videosCount: data.videos?.length ?? 0,
    creatorsCount: data.creators?.length ?? 0,
    campaignsCount: data.campaigns?.length ?? 0,
  });

  // Now we can safely use data since we've checked it above
  const videos = data.videos as Video[];
  const creators = data.creators;
  const campaigns = data.campaigns;
  const contracts = data.contracts as Doc<"creatorContracts">[];
  const videoToContractMap = data.videoToContractMap as Record<string, string>;
  const contractToCreatorMap = data.contractToCreatorMap as Record<
    string,
    string
  >;

  // Calculate stats
  const totalViews = videos.reduce((sum, video) => sum + (video.views ?? 0), 0);
  const totalVideos = videos.length;

  // Calculate unique creators count
  const uniqueCreatorIds = new Set<string>();
  for (const video of videos) {
    const contractId = videoToContractMap[video._id];
    if (contractId) {
      const creatorId = contractToCreatorMap[contractId];
      if (creatorId) {
        uniqueCreatorIds.add(creatorId);
      }
    }
  }
  const uniqueCreatorsCount = uniqueCreatorIds.size;

  // Create a map of contract ID to contract for easy access
  const contractMap = new Map<string, Doc<"creatorContracts">>();
  for (const contract of contracts) {
    contractMap.set(contract._id as unknown as string, contract);
  }

  // Create a map of campaign ID to campaign for easy access
  const campaignMap = new Map<Id<"campaigns">, Doc<"campaigns">>();
  for (const campaign of campaigns) {
    campaignMap.set(campaign._id, campaign);
  }

  const now = Date.now();

  // Breakdown tracking
  interface CostBreakdown {
    flatFeePerVideo: number;
    cpmCost: number;
    timePeriodCost: number;
    total: number;
  }

  let cost = 0;
  let predefinedCpm = 0;
  let hasChallengeCampaigns = false;
  let hasNonChallengeCampaigns = false;
  const costBreakdown: CostBreakdown = {
    flatFeePerVideo: 0,
    cpmCost: 0,
    timePeriodCost: 0,
    total: 0,
  };

  // Group videos by contract to handle "totalViews" type CPM and per-contract campaign logic
  const videosByContract = new Map<string, Video[]>();
  for (const video of videos) {
    const contractId = videoToContractMap[video._id];
    if (contractId) {
      const contractIdString = contractId as unknown as string;
      if (!videosByContract.has(contractIdString)) {
        videosByContract.set(contractIdString, []);
      }
      const contractVideosList = videosByContract.get(contractIdString);
      if (contractVideosList) {
        contractVideosList.push(video);
      }
    }
  }

  // Calculate cost for each contract individually
  // Each contract may belong to a different campaign with different terms
  for (const [contractIdString, contractVideos] of videosByContract.entries()) {
    const contract = contractMap.get(contractIdString);
    if (!contract) continue;

    // Get the campaign for this specific contract
    const contractCampaign = campaignMap.get(contract.campaignId);
    const isChallengeCampaign = contractCampaign?.type === "challenge";

    // Calculate this contract's campaign timeline for time period costs
    const campaignStartDate =
      contractCampaign?._creationTime ?? contract.startDate;
    const campaignEndDate = contractCampaign?.endDate ?? contract.endDate;
    const effectiveEndDate = campaignEndDate > now ? now : campaignEndDate;

    if (isChallengeCampaign && contractCampaign?.predefinedCpm) {
      // Challenge campaign: use predefinedCPM for videos in this contract
      hasChallengeCampaigns = true;
      const contractViews = contractVideos.reduce(
        (sum, video) => sum + (video.views ?? 0),
        0,
      );
      const contractCpmCost =
        (contractCampaign.predefinedCpm * contractViews) / 1000;
      costBreakdown.cpmCost += contractCpmCost;
      cost += contractCpmCost;

      // Track the predefinedCPM (use the first one found, or average if multiple)
      if (predefinedCpm === 0) {
        predefinedCpm = contractCampaign.predefinedCpm;
      }
    } else {
      // Non-challenge campaign
      hasNonChallengeCampaigns = true;
      // CiR or influencer campaign: use this contract's terms (flat fee + CPM)

      // Get flat fee per video
      const flatFeePerVideo = contract.flatFee?.perVideo ?? 0;

      // Calculate flat fee costs for all videos in this contract
      const flatFeeCost = flatFeePerVideo * contractVideos.length;
      costBreakdown.flatFeePerVideo += flatFeeCost;

      // Calculate CPM costs based on type
      let cpmCost = 0;

      if (contract.cpmRate?.type === "perVideo") {
        // Per video CPM: calculate cost for each video individually
        for (const video of contractVideos) {
          const views = video.views ?? 0;
          const threshold = contract.cpmRate.threshold ?? 0;
          const cpmRate = contract.cpmRate.rate ?? 0;
          const maxPayout = contract.cpmRate.maxPayout;

          if (views >= threshold) {
            let videoCpmCost = (cpmRate * views) / 1000;

            // Apply max payout cap if exists
            if (maxPayout) {
              videoCpmCost = Math.min(videoCpmCost, maxPayout);
            }

            cpmCost += videoCpmCost;
          }
        }
      } else if (contract.cpmRate?.type === "totalViews") {
        // Total views CPM: calculate based on total views across all videos in this contract
        const totalContractViews = contractVideos.reduce(
          (sum, video) => sum + (video.views ?? 0),
          0,
        );
        const threshold = contract.cpmRate.threshold ?? 0;
        const cpmRate = contract.cpmRate.rate ?? 0;
        const maxPayout = contract.cpmRate.maxPayout;

        if (totalContractViews >= threshold) {
          cpmCost = (cpmRate * totalContractViews) / 1000;

          // Apply max payout cap if exists
          if (maxPayout) {
            cpmCost = Math.min(cpmCost, maxPayout);
          }
        }
      }

      costBreakdown.cpmCost += cpmCost;

      // Calculate flat fee time period (retainer) based on this contract's campaign timeline
      // NOTE: This is calculated once per contract, not per video.
      // If a creator has multiple videos, they're all under the same contract,
      // so the retainer is only calculated once for that contract.
      // Use contract start date if it's later than campaign start, otherwise use campaign start
      let timePeriodCost = 0;
      if (contract.flatFee?.timePeriod) {
        const timePeriodDays = contract.flatFee.timePeriod.days;
        const timePeriodAmount = contract.flatFee.timePeriod.amount;

        // Use contract start date if it's later than campaign start, otherwise use campaign start
        const contractStartDate = contract.startDate;
        const effectiveStartDate =
          contractStartDate > campaignStartDate
            ? contractStartDate
            : campaignStartDate;

        // Calculate days elapsed from effective start to campaign end (or now)
        const contractDaysElapsed = Math.floor(
          (effectiveEndDate - effectiveStartDate) / (1000 * 60 * 60 * 24),
        );

        // Calculate how many time periods have elapsed
        if (contractDaysElapsed >= timePeriodDays && contractDaysElapsed > 0) {
          timePeriodCost =
            Math.floor(contractDaysElapsed / timePeriodDays) * timePeriodAmount;
        }
      }

      costBreakdown.timePeriodCost += timePeriodCost;

      cost += flatFeeCost + cpmCost + timePeriodCost;
    }
  }

  costBreakdown.total = cost;

  // Create a map of creator info for display
  const creatorMap = new Map(creators.map((c) => [c._id as string, c]));

  // Get selected campaigns for display
  const selectedCampaigns =
    allCampaigns?.filter((c) => selectedCampaignIds.has(c._id)) ?? [];

  return (
    <TooltipProvider>
      <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
        <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4">
              <Link
                to="/dashboard"
                className="flex items-center justify-center w-10 h-10 rounded-lg border border-border bg-card hover:bg-secondary transition-colors"
                aria-label="Back to dashboard"
              >
                <ArrowLeft className="h-5 w-5 text-primary" />
              </Link>
              <h1 className="text-3xl font-bold text-primary">
                {dashboardTitle}
              </h1>
            </div>

            {/* Time Filter */}
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center p-4 border border-border rounded-lg bg-card">
              <div className="flex flex-col sm:flex-row gap-4 flex-1">
                <div className="flex flex-col gap-2 min-w-[140px]">
                  <Label htmlFor="start-date" className="text-sm font-medium">
                    Start Date
                  </Label>
                  <Input
                    id="start-date"
                    type="date"
                    value={dateRange.startDate}
                    onChange={(e) =>
                      setDateRange((prev) => ({
                        ...prev,
                        startDate: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="flex flex-col gap-2 min-w-[140px]">
                  <Label htmlFor="end-date" className="text-sm font-medium">
                    End Date
                  </Label>
                  <Input
                    id="end-date"
                    type="date"
                    value={dateRange.endDate}
                    onChange={(e) =>
                      setDateRange((prev) => ({
                        ...prev,
                        endDate: e.target.value,
                      }))
                    }
                    min={dateRange.startDate}
                  />
                </div>
              </div>
              {(dateRange.startDate || dateRange.endDate) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDateRange({ startDate: "", endDate: "" })}
                >
                  Clear Dates
                </Button>
              )}
            </div>

            {/* Filter Mode Selector */}
            <Tabs
              value={filterMode}
              onValueChange={(value) => setFilterMode(value as FilterMode)}
              className="w-full"
            >
              <TabsList>
                <TabsTrigger value="campaigns">Filter by Campaigns</TabsTrigger>
                <TabsTrigger value="creators">Filter by Creators</TabsTrigger>
                <TabsTrigger value="tags">Filter by Tags</TabsTrigger>
              </TabsList>

              {/* Campaigns Filter */}
              <TabsContent value="campaigns" className="mt-4">
                <div className="w-full">
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    <Checkbox
                      id="all-campaigns"
                      checked={showAllCampaigns}
                      onCheckedChange={(checked) => {
                        setShowAllCampaigns(checked === true);
                        if (checked) {
                          setSelectedCampaignIds(new Set());
                        }
                      }}
                    />
                    <label
                      htmlFor="all-campaigns"
                      className="text-sm font-medium cursor-pointer"
                    >
                      All Campaigns
                    </label>
                  </div>
                  {!showAllCampaigns && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-primary/60">
                        Selected Campaigns:
                      </span>
                      {selectedCampaigns.map((campaign) => (
                        <Badge
                          key={campaign._id}
                          variant="secondary"
                          className="flex items-center gap-1.5 px-3 py-1"
                        >
                          <span>
                            {campaign.name ||
                              `Campaign ${campaign._id.slice(-6)}`}
                            {campaign.app && (
                              <span className="text-xs text-primary/60 ml-1.5">
                                ({campaign.app.name})
                              </span>
                            )}
                          </span>
                          <button
                            onClick={() => handleRemoveCampaign(campaign._id)}
                            className="ml-1 rounded-full hover:bg-primary/20 p-0.5 transition-colors"
                            aria-label={`Remove ${campaign.name || "campaign"}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                      <Popover
                        open={isPopoverOpen}
                        onOpenChange={setIsPopoverOpen}
                      >
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5"
                          >
                            <Plus className="h-4 w-4" />
                            Add Campaign
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-80 p-0" align="start">
                          <div className="p-2">
                            <div className="text-sm font-medium mb-2 px-2">
                              Select Campaigns
                            </div>
                            {availableCampaigns.length === 0 ? (
                              <div className="px-2 py-4 text-sm text-primary/60 text-center">
                                All campaigns are already selected
                              </div>
                            ) : (
                              <ScrollArea className="h-[300px]">
                                <div className="space-y-1">
                                  {availableCampaigns.map((campaign) => (
                                    <button
                                      key={campaign._id}
                                      onClick={() =>
                                        handleAddCampaign(campaign._id)
                                      }
                                      className="w-full text-left px-3 py-2 rounded-md hover:bg-secondary transition-colors"
                                    >
                                      <div className="flex flex-col items-start">
                                        <span className="font-medium text-sm">
                                          {campaign.name ||
                                            `Campaign ${campaign._id.slice(-6)}`}
                                        </span>
                                        {campaign.app && (
                                          <span className="text-xs text-primary/60">
                                            {campaign.app.name}
                                          </span>
                                        )}
                                      </div>
                                    </button>
                                  ))}
                                </div>
                              </ScrollArea>
                            )}
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* Creators Filter */}
              <TabsContent value="creators" className="mt-4">
                <div className="w-full">
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    <Checkbox
                      id="all-creators"
                      checked={showAllCreators}
                      onCheckedChange={(checked) => {
                        setShowAllCreators(checked === true);
                        if (checked) {
                          setSelectedCreatorIds(new Set());
                        }
                      }}
                    />
                    <label
                      htmlFor="all-creators"
                      className="text-sm font-medium cursor-pointer"
                    >
                      All Creators
                    </label>
                  </div>
                  {!showAllCreators && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-primary/60">
                        Selected Creators:
                      </span>
                      {selectedCreators.map((creator) => (
                        <Badge
                          key={creator._id}
                          variant="secondary"
                          className="flex items-center gap-1.5 px-3 py-1"
                        >
                          <span>{creator.name || "Unknown Creator"}</span>
                          <button
                            onClick={() => handleRemoveCreator(creator._id)}
                            className="ml-1 rounded-full hover:bg-primary/20 p-0.5 transition-colors"
                            aria-label={`Remove ${creator.name || "creator"}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                      <Popover
                        open={isPopoverOpen}
                        onOpenChange={setIsPopoverOpen}
                      >
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5"
                          >
                            <Plus className="h-4 w-4" />
                            Add Creator
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-80 p-0" align="start">
                          <div className="p-2">
                            <div className="text-sm font-medium mb-2 px-2">
                              Search and Select Creators
                            </div>
                            <div className="px-2 mb-2">
                              <div className="relative">
                                <Search className="absolute left-2 top-2.5 h-4 w-4 text-primary/40" />
                                <Input
                                  placeholder="Search creators..."
                                  value={creatorSearchQuery}
                                  onChange={(e) =>
                                    setCreatorSearchQuery(e.target.value)
                                  }
                                  className="pl-8"
                                />
                              </div>
                            </div>
                            {isCreatorsLoading ? (
                              <div className="px-2 py-4 text-sm text-primary/60 text-center">
                                Loading creators...
                              </div>
                            ) : availableCreators.length === 0 ? (
                              <div className="px-2 py-4 text-sm text-primary/60 text-center">
                                {creatorSearchQuery
                                  ? "No creators found"
                                  : "All creators are already selected"}
                              </div>
                            ) : (
                              <ScrollArea className="h-[300px]">
                                <div className="space-y-1">
                                  {availableCreators.map((creator) => (
                                    <button
                                      key={creator._id}
                                      onClick={() =>
                                        handleAddCreator(creator._id)
                                      }
                                      className="w-full text-left px-3 py-2 rounded-md hover:bg-secondary transition-colors"
                                    >
                                      <span className="font-medium text-sm">
                                        {creator.name || "Unknown Creator"}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </ScrollArea>
                            )}
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* Tags Filter */}
              <TabsContent value="tags" className="mt-4">
                <div className="w-full">
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    <Checkbox
                      id="all-tags"
                      checked={showAllTags}
                      onCheckedChange={(checked) => {
                        setShowAllTags(checked === true);
                        if (checked) {
                          setSelectedTags(new Set());
                        }
                      }}
                    />
                    <label
                      htmlFor="all-tags"
                      className="text-sm font-medium cursor-pointer"
                    >
                      All Tags
                    </label>
                  </div>
                  {!showAllTags && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-primary/60">
                        Selected Tags:
                      </span>
                      {Array.from(selectedTags).map((tag) => (
                        <Badge
                          key={tag}
                          variant="secondary"
                          className="flex items-center gap-1.5 px-3 py-1"
                        >
                          <span>{tag}</span>
                          <button
                            onClick={() => handleToggleTag(tag)}
                            className="ml-1 rounded-full hover:bg-primary/20 p-0.5 transition-colors"
                            aria-label={`Remove ${tag}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                      <div className="flex items-center gap-2 ml-2">
                        {availableTags.map((tag) => (
                          <div
                            key={tag}
                            className="flex items-center gap-2 px-3 py-1.5 border rounded-md hover:bg-secondary transition-colors"
                          >
                            <Checkbox
                              id={`tag-${tag}`}
                              checked={selectedTags.has(tag)}
                              onCheckedChange={() => handleToggleTag(tag)}
                            />
                            <label
                              htmlFor={`tag-${tag}`}
                              className="text-sm font-medium cursor-pointer"
                            >
                              {tag}
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </div>

          {/* Stats Section */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            {/* Total Views Card */}
            <div className="rounded-lg border border-border bg-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-primary/60">
                  Total Views
                </h3>
                <Eye className="h-5 w-5 text-primary/60" />
              </div>
              <p className="text-3xl font-semibold text-primary">
                {formatNumber(totalViews)}
              </p>
            </div>

            {/* Total Videos Posted Card */}
            <div className="rounded-lg border border-border bg-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-primary/60">
                  Total Videos Posted
                </h3>
              </div>
              <p className="text-3xl font-semibold text-primary">
                {formatNumber(totalVideos)}
              </p>
            </div>

            {/* Total Unique Creators Card */}
            <div className="rounded-lg border border-border bg-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-primary/60">
                  Total Unique Creators
                </h3>
              </div>
              <p className="text-3xl font-semibold text-primary">
                {formatNumber(uniqueCreatorsCount)}
              </p>
            </div>

            {/* Cost Card */}
            <div className="rounded-lg border border-border bg-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-primary/60">Cost</h3>
              </div>
              <p className="text-3xl font-semibold text-primary">
                {formatCurrency(cost)}
              </p>
              {hasChallengeCampaigns &&
                !hasNonChallengeCampaigns &&
                predefinedCpm > 0 && (
                  <p className="text-xs text-primary/60 mt-2">
                    CPM: {formatCurrency(predefinedCpm)}
                  </p>
                )}
              {(hasNonChallengeCampaigns ||
                (hasChallengeCampaigns && hasNonChallengeCampaigns)) && (
                <>
                  <p className="text-xs text-primary/60 mt-2">
                    Based on contract terms
                    {hasChallengeCampaigns &&
                      hasNonChallengeCampaigns &&
                      " (mixed campaign types)"}
                  </p>
                  {(costBreakdown.flatFeePerVideo > 0 ||
                    costBreakdown.cpmCost > 0 ||
                    costBreakdown.timePeriodCost > 0) && (
                    <Accordion type="single" collapsible className="mt-3">
                      <AccordionItem
                        value="cost-breakdown"
                        className="border-0"
                      >
                        <AccordionTrigger className="text-xs text-primary/60 py-2 hover:no-underline">
                          View cost breakdown
                        </AccordionTrigger>
                        <AccordionContent className="pt-2">
                          <div className="space-y-2 text-xs">
                            {costBreakdown.flatFeePerVideo > 0 && (
                              <div className="flex justify-between items-center">
                                <span className="text-primary/60">
                                  Flat fee per video:
                                </span>
                                <span className="font-medium text-primary">
                                  {formatCurrency(
                                    costBreakdown.flatFeePerVideo,
                                  )}
                                </span>
                              </div>
                            )}
                            {costBreakdown.cpmCost > 0 && (
                              <div className="flex justify-between items-center">
                                <span className="text-primary/60">
                                  CPM costs:
                                </span>
                                <span className="font-medium text-primary">
                                  {formatCurrency(costBreakdown.cpmCost)}
                                </span>
                              </div>
                            )}
                            {costBreakdown.timePeriodCost > 0 && (
                              <div className="flex justify-between items-center">
                                <span className="text-primary/60">
                                  Retainer payments:
                                </span>
                                <span className="font-medium text-primary">
                                  {formatCurrency(costBreakdown.timePeriodCost)}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between items-center pt-2 border-t border-border">
                              <span className="font-semibold text-primary">
                                Total:
                              </span>
                              <span className="font-semibold text-primary">
                                {formatCurrency(costBreakdown.total)}
                              </span>
                            </div>
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    </Accordion>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Video Analytics Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Total Views Over Time - Takes 2 columns */}
            <div className="lg:col-span-2">
              <Card className="p-6 min-h-[500px] h-full">
                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-2">
                    <h3 className="text-lg font-semibold text-primary">
                      Total Views Over Time
                    </h3>
                    <UITooltip>
                      <TooltipTrigger>
                        <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="max-w-xs">
                          Shows views over time for approved videos from
                          selected campaigns.
                        </p>
                      </TooltipContent>
                    </UITooltip>
                  </div>
                  <p className="text-sm text-primary/60 mb-4">
                    Track views across different platforms
                  </p>
                </div>

                {isAnalyticsLoading ? (
                  <div className="h-96 flex items-center justify-center">
                    <div className="text-primary/60">Loading analytics...</div>
                  </div>
                ) : hasVideoAnalytics ? (
                  <div className="h-96">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData.viewsChart}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          className="opacity-30"
                        />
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

                        {analyticsData?.platforms?.map((platform) => (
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
                ) : (
                  <div className="h-96 flex items-center justify-center">
                    <div className="text-center">
                      <Video className="h-12 w-12 text-primary/40 mx-auto mb-4" />
                      <h3 className="text-lg font-medium text-primary mb-2">
                        No Video Analytics
                      </h3>
                      <p className="text-sm text-primary/60">
                        No video analytics data available yet
                      </p>
                    </div>
                  </div>
                )}
              </Card>
            </div>

            {/* Views Distribution Pie Chart */}
            <Card className="p-6 min-h-[500px] h-full">
              <div className="mb-6">
                <div className="flex items-center gap-2 mb-2">
                  <h3 className="text-lg font-semibold text-primary">
                    Views by Platform
                  </h3>
                  <UITooltip>
                    <TooltipTrigger>
                      <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="max-w-xs">
                        Shows distribution of views across platforms.
                      </p>
                    </TooltipContent>
                  </UITooltip>
                </div>
                <p className="text-sm text-primary/60 mb-4">
                  Distribution across platforms
                </p>
              </div>

              {isAnalyticsLoading ? (
                <div className="h-96 flex items-center justify-center">
                  <div className="text-primary/60">Loading analytics...</div>
                </div>
              ) : hasVideoAnalytics && chartData.pieChart.length > 0 ? (
                <>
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
                </>
              ) : (
                <div className="h-96 flex items-center justify-center">
                  <div className="text-center">
                    <Video className="h-12 w-12 text-primary/40 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-primary mb-2">
                      No Platform Data
                    </h3>
                    <p className="text-sm text-primary/60">
                      No platform analytics data available yet
                    </p>
                  </div>
                </div>
              )}
            </Card>
          </div>

          {/* Videos Posted Over Time */}
          <Card className="p-6 min-h-[500px]">
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-2">
                <h3 className="text-lg font-semibold text-primary">
                  Videos Posted Over Time
                </h3>
                <UITooltip>
                  <TooltipTrigger>
                    <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="max-w-xs">
                      Shows video publishing activity over time for approved
                      videos.
                    </p>
                  </TooltipContent>
                </UITooltip>
              </div>
              <p className="text-sm text-primary/60 mb-4">
                Track video publishing activity across platforms
              </p>
            </div>

            {isAnalyticsLoading ? (
              <div className="h-96 flex items-center justify-center">
                <div className="text-primary/60">Loading analytics...</div>
              </div>
            ) : hasVideoAnalytics ? (
              <div className="h-96">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData.videosChart}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      className="opacity-30"
                    />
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

                    {analyticsData?.platforms?.map((platform) => (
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
            ) : (
              <div className="h-96 flex items-center justify-center">
                <div className="text-center">
                  <Video className="h-12 w-12 text-primary/40 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-primary mb-2">
                    No Video Data
                  </h3>
                  <p className="text-sm text-primary/60">
                    No video analytics data available yet
                  </p>
                </div>
              </div>
            )}
          </Card>

          {/* Top Videos */}
          <Card className="p-6 min-h-[400px]">
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-2">
                <Video className="h-5 w-5 text-primary/70" />
                <h3 className="text-lg font-semibold text-primary">
                  Top Videos (Approved)
                </h3>
                <UITooltip>
                  <TooltipTrigger>
                    <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="max-w-xs">
                      Shows the best performing approved videos ranked by total
                      views.
                    </p>
                  </TooltipContent>
                </UITooltip>
              </div>
              <p className="text-sm text-primary/60 mb-4">
                Highest performing approved videos
              </p>
            </div>

            {isTopVideosLoading ? (
              <div className="h-48 bg-gray-100 rounded animate-pulse flex items-center justify-center">
                <div className="text-primary/60">Loading top videos...</div>
              </div>
            ) : topVideosData?.videos && topVideosData.videos.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                {topVideosData.videos.map((video) => (
                  <div
                    key={video.videoId}
                    className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 space-y-3"
                  >
                    <div className="space-y-1">
                      <div className="text-lg font-bold text-primary">
                        #{video.rank} = {formatNumber(video.views)} views
                      </div>
                      <div className="text-sm font-semibold text-primary/70">
                        {video.medianMultiplier}x Median
                      </div>
                      <a
                        href={video.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-sm text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 hover:underline truncate"
                        title={video.title || "Video"}
                      >
                        {video.title
                          ? video.title.length > 40
                            ? `${video.title.substring(0, 40)}...`
                            : video.title
                          : "Untitled Video"}
                      </a>
                    </div>

                    <div className="space-y-1">
                      <div className="text-sm text-primary/60">
                        by{" "}
                        <span className="font-medium">
                          {video.creator.name}
                        </span>
                      </div>
                      <div className="text-sm text-primary/60">
                        {video.creator.followers > 0
                          ? `${formatNumber(video.creator.followers)} followers`
                          : "Followers: N/A"}
                      </div>
                      <div className="text-sm font-medium text-primary/80 capitalize">
                        {video.platform === "youtube-shorts"
                          ? "YT Short"
                          : video.platform === "youtube"
                            ? "YT Long"
                            : video.platform}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <Video className="h-12 w-12 text-primary/40 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-primary mb-2">
                  No Videos Found
                </h3>
                <p className="text-sm text-primary/60">
                  No approved videos found in the selected campaigns.
                </p>
              </div>
            )}
          </Card>

          {/* Leaderboard */}
          <Card className="p-6 min-h-[500px]">
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-2">
                <h3 className="text-lg font-semibold text-primary">
                  Top Creators
                </h3>
                <UITooltip>
                  <TooltipTrigger>
                    <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="max-w-xs">
                      Shows the top creators based on their total views and
                      engagement metrics.
                    </p>
                  </TooltipContent>
                </UITooltip>
              </div>
              <p className="text-sm text-primary/60 mb-4">
                Overview of the most active creators in the selected campaigns.
              </p>
            </div>

            {isLeaderboardLoading ? (
              <div className="h-96 bg-gray-100 rounded animate-pulse flex items-center justify-center">
                <div className="text-primary/60">Loading leaderboard...</div>
              </div>
            ) : leaderboardData && leaderboardData.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-700">
                      <th className="text-left py-3 px-4 font-semibold text-primary">
                        Rank
                      </th>
                      <th className="text-left py-3 px-4 font-semibold text-primary">
                        Creator
                      </th>
                      <th className="text-right py-3 px-4 font-semibold text-primary">
                        Total Views
                      </th>
                      <th className="text-right py-3 px-4 font-semibold text-primary">
                        Total Likes
                      </th>
                      <th className="text-right py-3 px-4 font-semibold text-primary">
                        Videos
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaderboardData.map((creator, index) => (
                      <tr
                        key={creator.creatorId}
                        className="border-b border-gray-100 dark:border-gray-700"
                      >
                        <td className="py-3 px-4 text-left text-primary">
                          <span className="text-primary/60">
                            {index === 0
                              ? "🥇"
                              : index === 1
                                ? "🥈"
                                : index === 2
                                  ? "🥉"
                                  : `#${index + 1}`}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-left text-primary">
                          <div className="flex items-center gap-3">
                            <img
                              src={creator.avatarUrl}
                              alt={creator.name}
                              className="h-8 w-8 rounded-full object-cover"
                            />
                            <Link
                              to="/creators/$creatorId"
                              params={{ creatorId: creator.creatorId }}
                              className="font-medium hover:underline text-primary"
                            >
                              {creator.name}
                            </Link>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right text-primary">
                          {formatNumber(creator.totalViews)}
                        </td>
                        <td className="py-3 px-4 text-right text-primary">
                          {formatNumber(creator.totalLikes)}
                        </td>
                        <td className="py-3 px-4 text-right text-primary">
                          {formatNumber(creator.totalVideos)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-12">
                <Users className="h-12 w-12 text-primary/40 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-primary mb-2">
                  No Creators Found
                </h3>
                <p className="text-sm text-primary/60">
                  No creators have posted approved videos in the selected
                  campaigns.
                </p>
              </div>
            )}
          </Card>

          {/* Video Project Stats Table */}
          {(filterMode === "campaigns" ||
            filterMode === "creators" ||
            filterMode === "tags") && (
            <Card className="p-6 min-h-[400px]">
              <div className="mb-6">
                <div className="flex items-center gap-2 mb-2">
                  <Video className="h-5 w-5 text-primary/70" />
                  <h3 className="text-lg font-semibold text-primary">
                    Video Project Status by Creator
                  </h3>
                  <UITooltip>
                    <TooltipTrigger>
                      <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="max-w-xs">
                        Shows the current status of video projects submitted by
                        each creator across all their campaigns.
                      </p>
                    </TooltipContent>
                  </UITooltip>
                </div>
                <p className="text-sm text-primary/60 mb-4">
                  Track video project submissions and their approval status
                </p>
              </div>

              {isVideoProjectStatsLoading ? (
                <div className="h-48 bg-gray-100 rounded animate-pulse flex items-center justify-center">
                  <div className="text-primary/60">
                    Loading video project stats...
                  </div>
                </div>
              ) : videoProjectStatsData && videoProjectStatsData.length > 0 ? (
                (() => {
                  // Sort data
                  const sortedData = [...videoProjectStatsData].sort((a, b) => {
                    if (!videoProjectSortColumn) return 0;
                    let aVal: string | number;
                    let bVal: string | number;
                    if (videoProjectSortColumn === "creatorName") {
                      aVal = a.creatorName.toLowerCase();
                      bVal = b.creatorName.toLowerCase();
                    } else {
                      aVal = a[videoProjectSortColumn];
                      bVal = b[videoProjectSortColumn];
                    }
                    if (videoProjectSortDirection === "asc") {
                      return aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
                    } else {
                      return aVal < bVal ? 1 : aVal > bVal ? -1 : 0;
                    }
                  });

                  // Calculate totals
                  const totals = sortedData.reduce(
                    (acc, stat) => ({
                      totalProjects: acc.totalProjects + stat.totalProjects,
                      teamReviewing: acc.teamReviewing + stat.teamReviewing,
                      brandReviewing: acc.brandReviewing + stat.brandReviewing,
                      needsCreatorReview:
                        acc.needsCreatorReview + stat.needsCreatorReview,
                      published: acc.published + stat.published,
                    }),
                    {
                      totalProjects: 0,
                      teamReviewing: 0,
                      brandReviewing: 0,
                      needsCreatorReview: 0,
                      published: 0,
                    },
                  );

                  const handleSort = (
                    column:
                      | "creatorName"
                      | "totalProjects"
                      | "teamReviewing"
                      | "brandReviewing"
                      | "needsCreatorReview"
                      | "published",
                  ) => {
                    if (videoProjectSortColumn === column) {
                      setVideoProjectSortDirection(
                        videoProjectSortDirection === "asc" ? "desc" : "asc",
                      );
                    } else {
                      setVideoProjectSortColumn(column);
                      setVideoProjectSortDirection("asc");
                    }
                  };

                  const SortIcon = ({
                    column,
                  }: {
                    column:
                      | "creatorName"
                      | "totalProjects"
                      | "teamReviewing"
                      | "brandReviewing"
                      | "needsCreatorReview"
                      | "published";
                  }) => {
                    if (videoProjectSortColumn !== column) {
                      return <ArrowUp className="h-3 w-3 ml-1 opacity-30" />;
                    }
                    return videoProjectSortDirection === "asc" ? (
                      <ArrowUp className="h-3 w-3 ml-1" />
                    ) : (
                      <ArrowDown className="h-3 w-3 ml-1" />
                    );
                  };

                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="border-b border-gray-200 dark:border-gray-700">
                            <th className="text-left py-3 px-4 font-semibold text-primary">
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleSort("creatorName")}
                                  className="flex items-center hover:opacity-80"
                                >
                                  Creator
                                  <SortIcon column="creatorName" />
                                </button>
                              </div>
                            </th>
                            <th className="text-right py-3 px-4 font-semibold text-primary">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleSort("totalProjects")}
                                  className="flex items-center hover:opacity-80"
                                >
                                  Total Projects
                                  <SortIcon column="totalProjects" />
                                </button>
                                <UITooltip>
                                  <TooltipTrigger>
                                    <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p className="max-w-xs">
                                      Total number of video projects submitted
                                      by this creator across all campaigns.
                                    </p>
                                  </TooltipContent>
                                </UITooltip>
                              </div>
                            </th>
                            <th className="text-right py-3 px-4 font-semibold text-primary">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleSort("teamReviewing")}
                                  className="flex items-center hover:opacity-80"
                                >
                                  Team Reviewed
                                  <SortIcon column="teamReviewing" />
                                </button>
                                <UITooltip>
                                  <TooltipTrigger>
                                    <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p className="max-w-xs">
                                      Number of video projects that have been
                                      reviewed by the team and received feedback
                                      (approved or rejected status).
                                    </p>
                                  </TooltipContent>
                                </UITooltip>
                              </div>
                            </th>
                            <th className="text-right py-3 px-4 font-semibold text-primary">
                              <div className="flex items-center justify-end gap-2">
                                <span className="text-sm text-primary/70">
                                  % to Team
                                </span>
                                <UITooltip>
                                  <TooltipTrigger>
                                    <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p className="max-w-xs">
                                      Percentage of total projects that reached
                                      team review stage (Team Reviewed / Total
                                      Projects).
                                    </p>
                                  </TooltipContent>
                                </UITooltip>
                              </div>
                            </th>
                            <th className="text-right py-3 px-4 font-semibold text-primary">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() =>
                                    handleSort("needsCreatorReview")
                                  }
                                  className="flex items-center hover:opacity-80"
                                >
                                  Needs Creator Review
                                  <SortIcon column="needsCreatorReview" />
                                </button>
                                <UITooltip>
                                  <TooltipTrigger>
                                    <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p className="max-w-xs">
                                      Number of video projects that have been
                                      rejected and need the creator to revise
                                      (team_rejected or rejected status).
                                    </p>
                                  </TooltipContent>
                                </UITooltip>
                              </div>
                            </th>
                            <th className="text-right py-3 px-4 font-semibold text-primary">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleSort("brandReviewing")}
                                  className="flex items-center hover:opacity-80"
                                >
                                  Brand Reviewed
                                  <SortIcon column="brandReviewing" />
                                </button>
                                <UITooltip>
                                  <TooltipTrigger>
                                    <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p className="max-w-xs">
                                      Number of video projects that have been
                                      reviewed by the brand and received
                                      feedback (approved or rejected status).
                                    </p>
                                  </TooltipContent>
                                </UITooltip>
                              </div>
                            </th>
                            <th className="text-right py-3 px-4 font-semibold text-primary">
                              <div className="flex items-center justify-end gap-2">
                                <span className="text-sm text-primary/70">
                                  % to Brand
                                </span>
                                <UITooltip>
                                  <TooltipTrigger>
                                    <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p className="max-w-xs">
                                      Percentage of team reviewed projects that
                                      reached brand review stage (Brand Reviewed
                                      / Team Reviewed).
                                    </p>
                                  </TooltipContent>
                                </UITooltip>
                              </div>
                            </th>
                            <th className="text-right py-3 px-4 font-semibold text-primary">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleSort("published")}
                                  className="flex items-center hover:opacity-80"
                                >
                                  Published
                                  <SortIcon column="published" />
                                </button>
                                <UITooltip>
                                  <TooltipTrigger>
                                    <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p className="max-w-xs">
                                      Number of video projects that have been
                                      published to social media platforms
                                      (linked to an approved contract video).
                                    </p>
                                  </TooltipContent>
                                </UITooltip>
                              </div>
                            </th>
                            <th className="text-right py-3 px-4 font-semibold text-primary">
                              <div className="flex items-center justify-end gap-2">
                                <span className="text-sm text-primary/70">
                                  % Published
                                </span>
                                <UITooltip>
                                  <TooltipTrigger>
                                    <Info className="h-4 w-4 text-primary/60 hover:text-primary/80" />
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p className="max-w-xs">
                                      Percentage of brand reviewed projects that
                                      were published (Published / Brand
                                      Reviewed).
                                    </p>
                                  </TooltipContent>
                                </UITooltip>
                              </div>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {sortedData.map((stat) => (
                            <Fragment key={stat.creatorId}>
                              <tr className="border-b border-gray-100 dark:border-gray-700">
                                <td className="py-3 px-4 text-left text-primary">
                                  <div className="flex flex-col gap-1">
                                    <div className="flex items-center gap-3">
                                      {stat.avatarUrl ? (
                                        <img
                                          src={stat.avatarUrl}
                                          alt={stat.creatorName}
                                          className="h-8 w-8 rounded-full object-cover"
                                        />
                                      ) : (
                                        <div className="h-8 w-8 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center">
                                          <Users className="h-4 w-4 text-primary/60" />
                                        </div>
                                      )}
                                      <Link
                                        to="/creators/$creatorId"
                                        params={{ creatorId: stat.creatorId }}
                                        className="font-medium hover:underline text-primary"
                                      >
                                        {stat.creatorName}
                                      </Link>
                                    </div>
                                    {stat.brandCounts &&
                                      stat.brandCounts.length > 0 && (
                                        <button
                                          onClick={() => {
                                            setExpandedCreatorIds((prev) => {
                                              const newSet = new Set(prev);
                                              if (newSet.has(stat.creatorId)) {
                                                newSet.delete(stat.creatorId);
                                              } else {
                                                newSet.add(stat.creatorId);
                                              }
                                              return newSet;
                                            });
                                          }}
                                          className="text-xs text-primary/60 hover:text-primary/80 flex items-center gap-1 ml-11 transition-colors"
                                        >
                                          {expandedCreatorIds.has(
                                            stat.creatorId,
                                          )
                                            ? "Hide"
                                            : "View"}{" "}
                                          by brand
                                          <ChevronDown
                                            className={`h-3 w-3 transition-transform ${
                                              expandedCreatorIds.has(
                                                stat.creatorId,
                                              )
                                                ? "rotate-180"
                                                : ""
                                            }`}
                                          />
                                        </button>
                                      )}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-right text-primary">
                                  {formatNumber(stat.totalProjects)}
                                </td>
                                <td className="py-3 px-4 text-right text-primary">
                                  {formatNumber(stat.teamReviewing)}
                                </td>
                                <td className="py-3 px-4 text-right text-primary text-sm">
                                  {stat.totalProjects > 0
                                    ? `${Math.round(
                                        (stat.teamReviewing /
                                          stat.totalProjects) *
                                          100,
                                      )}%`
                                    : "-"}
                                </td>
                                <td className="py-3 px-4 text-right text-primary">
                                  {formatNumber(stat.needsCreatorReview)}
                                </td>
                                <td className="py-3 px-4 text-right text-primary">
                                  {formatNumber(stat.brandReviewing)}
                                </td>
                                <td className="py-3 px-4 text-right text-primary text-sm">
                                  {stat.teamReviewing > 0
                                    ? `${Math.round(
                                        (stat.brandReviewing /
                                          stat.teamReviewing) *
                                          100,
                                      )}%`
                                    : "-"}
                                </td>
                                <td className="py-3 px-4 text-right text-primary">
                                  {formatNumber(stat.published)}
                                </td>
                                <td className="py-3 px-4 text-right text-primary text-sm">
                                  {stat.brandReviewing > 0
                                    ? `${Math.round(
                                        (stat.published / stat.brandReviewing) *
                                          100,
                                      )}%`
                                    : "-"}
                                </td>
                              </tr>
                              {/* Brand breakdown rows */}
                              {expandedCreatorIds.has(stat.creatorId) &&
                                stat.brandCounts &&
                                stat.brandCounts.length > 0 &&
                                stat.brandCounts.map((brand) => (
                                  <tr
                                    key={`${stat.creatorId}-${brand.appId}`}
                                    className="border-b border-gray-100 dark:border-gray-700 bg-secondary/30"
                                  >
                                    <td className="py-2 px-4 text-left text-primary pl-12">
                                      <span className="text-sm text-primary/70">
                                        └ {brand.appName}
                                      </span>
                                    </td>
                                    <td className="py-2 px-4 text-right text-primary text-sm">
                                      {formatNumber(brand.totalProjects)}
                                    </td>
                                    <td className="py-2 px-4 text-right text-primary text-sm">
                                      {formatNumber(brand.teamReviewing)}
                                    </td>
                                    <td className="py-2 px-4 text-right text-primary text-sm">
                                      {brand.totalProjects > 0
                                        ? `${Math.round(
                                            (brand.teamReviewing /
                                              brand.totalProjects) *
                                              100,
                                          )}%`
                                        : "-"}
                                    </td>
                                    <td className="py-2 px-4 text-right text-primary text-sm">
                                      {formatNumber(brand.needsCreatorReview)}
                                    </td>
                                    <td className="py-2 px-4 text-right text-primary text-sm">
                                      {formatNumber(brand.brandReviewing)}
                                    </td>
                                    <td className="py-2 px-4 text-right text-primary text-sm">
                                      {brand.teamReviewing > 0
                                        ? `${Math.round(
                                            (brand.brandReviewing /
                                              brand.teamReviewing) *
                                              100,
                                          )}%`
                                        : "-"}
                                    </td>
                                    <td className="py-2 px-4 text-right text-primary text-sm">
                                      {formatNumber(brand.published)}
                                    </td>
                                    <td className="py-2 px-4 text-right text-primary text-sm">
                                      {brand.brandReviewing > 0
                                        ? `${Math.round(
                                            (brand.published /
                                              brand.brandReviewing) *
                                              100,
                                          )}%`
                                        : "-"}
                                    </td>
                                  </tr>
                                ))}
                            </Fragment>
                          ))}
                          {/* Totals row */}
                          <tr className="border-t-2 border-gray-300 dark:border-gray-600 bg-secondary/50 font-semibold">
                            <td className="py-3 px-4 text-left text-primary">
                              Total
                            </td>
                            <td className="py-3 px-4 text-right text-primary">
                              {formatNumber(totals.totalProjects)}
                            </td>
                            <td className="py-3 px-4 text-right text-primary">
                              {formatNumber(totals.teamReviewing)}
                            </td>
                            <td className="py-3 px-4 text-right text-primary text-sm">
                              {totals.totalProjects > 0
                                ? `${Math.round(
                                    (totals.teamReviewing /
                                      totals.totalProjects) *
                                      100,
                                  )}%`
                                : "-"}
                            </td>
                            <td className="py-3 px-4 text-right text-primary">
                              {formatNumber(totals.needsCreatorReview)}
                            </td>
                            <td className="py-3 px-4 text-right text-primary">
                              {formatNumber(totals.brandReviewing)}
                            </td>
                            <td className="py-3 px-4 text-right text-primary text-sm">
                              {totals.teamReviewing > 0
                                ? `${Math.round(
                                    (totals.brandReviewing /
                                      totals.teamReviewing) *
                                      100,
                                  )}%`
                                : "-"}
                            </td>
                            <td className="py-3 px-4 text-right text-primary">
                              {formatNumber(totals.published)}
                            </td>
                            <td className="py-3 px-4 text-right text-primary text-sm">
                              {totals.brandReviewing > 0
                                ? `${Math.round(
                                    (totals.published / totals.brandReviewing) *
                                      100,
                                  )}%`
                                : "-"}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  );
                })()
              ) : (
                <div className="text-center py-12">
                  <Video className="h-12 w-12 text-primary/40 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-primary mb-2">
                    No Video Projects Found
                  </h3>
                  <p className="text-sm text-primary/60">
                    No video projects have been submitted by the selected
                    creators yet.
                  </p>
                </div>
              )}
            </Card>
          )}

          {/* Videos Table */}
          <div className="rounded-lg border border-border bg-card">
            <div className="overflow-x-auto">
              {videos.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <p className="mb-4 text-lg text-primary/60">
                    No approved videos found
                  </p>
                  <p className="text-sm text-primary/60">
                    Approved videos from the selected campaigns will appear
                    here.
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
                        Date Posted
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {videos.map((video) => {
                      // Find creator for this video through contract mapping
                      const contractId = videoToContractMap[video._id];
                      const creatorId = contractId
                        ? contractToCreatorMap[contractId]
                        : null;
                      const creator = creatorId
                        ? creatorMap.get(creatorId as Id<"creators">)
                        : null;

                      return (
                        <tr key={video._id} className="hover:bg-secondary/50">
                          <td className="px-6 py-4">
                            <a
                              href={video.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm text-primary hover:underline"
                            >
                              {truncateText(video.title ?? "No title", 60)}
                            </a>
                          </td>
                          <td className="px-6 py-4">
                            {creator ? (
                              <Link
                                to="/creators/$creatorId"
                                params={{ creatorId: creator._id }}
                                className="text-sm text-primary hover:underline"
                              >
                                {creator.name}
                              </Link>
                            ) : (
                              <span className="text-sm text-primary">
                                Unknown Creator
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex justify-center">
                              <PlatformIcon platform={video.platform ?? ""} />
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {formatNumber(video.views ?? 0)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {formatNumber(video.likes ?? 0)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {video.platform === "youtube" ||
                            video.platform === "youtube-shorts" ||
                            video.platform === "tiktok"
                              ? "N/A"
                              : formatNumber(video.bookmarks ?? 0)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {video.platform === "youtube" ||
                            video.platform === "youtube-shorts"
                              ? "N/A"
                              : formatNumber(video.shares ?? 0)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {formatNumber(video.comments ?? 0)}
                          </td>
                          <td className="px-6 py-4 text-right text-sm text-primary">
                            {video.postDate
                              ? format(new Date(video.postDate), "dd/MM/yy")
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
        </div>
      </div>
    </TooltipProvider>
  );
}
