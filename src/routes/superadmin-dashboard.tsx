import { ArrowLeft } from "lucide-react";
import { Doc, Id } from "@cvx/_generated/dataModel";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TEAM_USER_IDS } from "@/constants/userIds";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";

// Helper to create stable query parameters using useMemo
// This ensures React Query only sees new references when values actually change

// Import extracted components
import { AnalyticsCharts } from "@/components/SuperAdminDashboard/AnalyticsCharts";
import { DateRangeFilter } from "@/components/SuperAdminDashboard/DateRangeFilter";
import {
  Filters,
  type FilterMode,
} from "@/components/SuperAdminDashboard/Filters";
import { Leaderboard } from "@/components/SuperAdminDashboard/Leaderboard";
import { StatsCards } from "@/components/SuperAdminDashboard/StatsCards";
import { TopVideos } from "@/components/SuperAdminDashboard/TopVideos";
import { VideoProjectStatsTable } from "@/components/SuperAdminDashboard/VideoProjectStatsTable";
import { VideosTable } from "@/components/SuperAdminDashboard/VideosTable";
import {
  calculateCost,
  type Video,
} from "@/components/SuperAdminDashboard/calculateCost";
import {
  useChartData,
  type PlatformData,
} from "@/components/SuperAdminDashboard/useChartData";

type DashboardVideo = Doc<"contractVideos"> & {
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  bookmarks?: number;
  earnings?: number;
};

type CampaignWithApp = Doc<"campaigns"> & {
  app: { _id: Id<"apps">; name: string } | null;
};

type CreatorWithNameFromQuery = {
  _id: Id<"creators">;
  name: string;
  userId: Id<"users">;
};

type CreatorWithNameFromDashboard = Doc<"creators"> & {
  name: string;
};

export const Route = createFileRoute("/superadmin-dashboard")({
  component: SuperAdminDashboard,
});

// Stable empty array references to prevent unnecessary re-renders
const EMPTY_CAMPAIGN_IDS: Id<"campaigns">[] = [];
const EMPTY_CREATOR_IDS: Id<"creators">[] = [];
const EMPTY_TAGS: string[] = [];

// Shared query configuration with timeout protection
// Limits retries to prevent infinite loops and sets reasonable timeouts
const QUERY_CONFIG = {
  refetchOnMount: false,
  refetchOnWindowFocus: false,
  staleTime: 0, // Always consider data stale to get fresh data immediately
  gcTime: 30 * 1000, // Keep in cache for 30 seconds (reduced from 5 minutes)
  retry: false, // Disable retries to prevent infinite loops
  retryDelay: 500, // Reduced delay (not used when retry is false)
  // Timeout: 30 seconds (handled by Convex client, but we limit retries)
} as const;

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

  // Refs to track if we've initialized default selections (prevent duplicate initializations)
  const hasInitializedCampaignRef = useRef(false);
  const hasInitializedCreatorRef = useRef(false);
  const hasInitializedTagRef = useRef(false);

  // Check if user is authenticated and is a team member
  const { data: user, isLoading: isUserLoading } = useQuery({
    ...QUERY_CONFIG,
    ...convexQuery(api.app.getCurrentUser, {}),
  });

  const isTeamMember = user ? TEAM_USER_IDS.includes(user._id) : false;

  // Get all campaigns for team members
  const {
    data: allCampaigns,
    isLoading: isCampaignsLoading,
    isError: isCampaignsError,
  } = useQuery({
    ...QUERY_CONFIG,
    enabled: isTeamMember,
    ...convexQuery(api.campaigns.getAllCampaignsForTeam, {}),
  });

  // Get creators for search (only when in creators mode)
  const { data: allCreators, isLoading: isCreatorsLoading } = useQuery({
    ...QUERY_CONFIG,
    enabled: isTeamMember && filterMode === "creators",
    ...convexQuery(api.creators.getAllCreatorsForTeam, {
      searchQuery: creatorSearchQuery || undefined,
    }),
  });

  // Available tags
  const availableTags = ["UGC Accelerator", "Creator Partner", "CiR"];

  // Set first campaign as default when campaigns load (only once)
  useEffect(() => {
    if (
      filterMode === "campaigns" &&
      allCampaigns &&
      allCampaigns.length > 0 &&
      selectedCampaignIds.size === 0 &&
      !isCampaignsLoading &&
      !showAllCampaigns &&
      !hasInitializedCampaignRef.current
    ) {
      hasInitializedCampaignRef.current = true;
      setSelectedCampaignIds(new Set([allCampaigns[0]._id]));
    }
    // Reset ref when filter mode changes away from campaigns
    if (filterMode !== "campaigns") {
      hasInitializedCampaignRef.current = false;
    }
  }, [
    filterMode,
    allCampaigns,
    selectedCampaignIds.size,
    isCampaignsLoading,
    showAllCampaigns,
  ]);

  // Set first creator as default when creators load and filter mode is creators (only once)
  useEffect(() => {
    if (
      filterMode === "creators" &&
      allCreators &&
      allCreators.length > 0 &&
      selectedCreatorIds.size === 0 &&
      !isCreatorsLoading &&
      !hasInitializedCreatorRef.current
    ) {
      hasInitializedCreatorRef.current = true;
      setSelectedCreatorIds(new Set([allCreators[0]._id]));
    }
    // Reset ref when filter mode changes away from creators
    if (filterMode !== "creators") {
      hasInitializedCreatorRef.current = false;
    }
  }, [filterMode, allCreators, selectedCreatorIds.size, isCreatorsLoading]);

  // Set first tag as default when filter mode is tags (only once)
  useEffect(() => {
    if (
      filterMode === "tags" &&
      availableTags.length > 0 &&
      selectedTags.size === 0 &&
      !hasInitializedTagRef.current
    ) {
      hasInitializedTagRef.current = true;
      setSelectedTags(new Set([availableTags[0]]));
    }
    // Reset ref when filter mode changes away from tags
    if (filterMode !== "tags") {
      hasInitializedTagRef.current = false;
    }
  }, [filterMode, availableTags, selectedTags.size]);

  // Convert Sets to arrays for queries - MEMOIZED to prevent unnecessary refetches
  // If "All" is selected, pass empty array (backend will handle it)
  // Use refs to track serialized versions and only update arrays when contents change
  const campaignIdsSerializedRef = useRef<string>("");
  const creatorIdsSerializedRef = useRef<string>("");
  const tagsSerializedRef = useRef<string>("");

  // Track serialized Set contents using useState - updated only when contents change
  const [campaignIdsSerialized, setCampaignIdsSerialized] =
    useState<string>("");
  const [creatorIdsSerialized, setCreatorIdsSerialized] = useState<string>("");
  const [tagsSerialized, setTagsSerialized] = useState<string>("");

  // Track previous sizes to detect changes
  const prevCampaignIdsSizeRef = useRef<number>(0);
  const prevCreatorIdsSizeRef = useRef<number>(0);
  const prevTagsSizeRef = useRef<number>(0);

  // Update serialized campaign IDs only when Set contents actually change
  useEffect(() => {
    if (showAllCampaigns) {
      if (campaignIdsSerializedRef.current !== "") {
        setCampaignIdsSerialized("");
        campaignIdsSerializedRef.current = "";
        prevCampaignIdsSizeRef.current = 0;
      }
      return;
    }

    const currentSize = selectedCampaignIds.size;
    // Only recompute if size changed (quick check)
    if (currentSize !== prevCampaignIdsSizeRef.current) {
      const sorted = Array.from(selectedCampaignIds).sort((a, b) =>
        a.localeCompare(b),
      );
      const serialized = JSON.stringify(sorted);
      if (serialized !== campaignIdsSerializedRef.current) {
        campaignIdsSerializedRef.current = serialized;
        setCampaignIdsSerialized(serialized);
        prevCampaignIdsSizeRef.current = currentSize;
      }
    } else {
      // Size is same, but contents might have changed - check serialization
      const sorted = Array.from(selectedCampaignIds).sort((a, b) =>
        a.localeCompare(b),
      );
      const serialized = JSON.stringify(sorted);
      if (serialized !== campaignIdsSerializedRef.current) {
        campaignIdsSerializedRef.current = serialized;
        setCampaignIdsSerialized(serialized);
      }
    }
  }, [showAllCampaigns, selectedCampaignIds]);

  // Update serialized creator IDs only when Set contents actually change
  useEffect(() => {
    if (showAllCreators) {
      if (creatorIdsSerializedRef.current !== "") {
        setCreatorIdsSerialized("");
        creatorIdsSerializedRef.current = "";
        prevCreatorIdsSizeRef.current = 0;
      }
      return;
    }

    const currentSize = selectedCreatorIds.size;
    if (currentSize !== prevCreatorIdsSizeRef.current) {
      const sorted = Array.from(selectedCreatorIds).sort((a, b) =>
        a.localeCompare(b),
      );
      const serialized = JSON.stringify(sorted);
      if (serialized !== creatorIdsSerializedRef.current) {
        creatorIdsSerializedRef.current = serialized;
        setCreatorIdsSerialized(serialized);
        prevCreatorIdsSizeRef.current = currentSize;
      }
    } else {
      const sorted = Array.from(selectedCreatorIds).sort((a, b) =>
        a.localeCompare(b),
      );
      const serialized = JSON.stringify(sorted);
      if (serialized !== creatorIdsSerializedRef.current) {
        creatorIdsSerializedRef.current = serialized;
        setCreatorIdsSerialized(serialized);
      }
    }
  }, [showAllCreators, selectedCreatorIds]);

  // Update serialized tags only when Set contents actually change
  useEffect(() => {
    if (showAllTags) {
      if (tagsSerializedRef.current !== "") {
        setTagsSerialized("");
        tagsSerializedRef.current = "";
        prevTagsSizeRef.current = 0;
      }
      return;
    }

    const currentSize = selectedTags.size;
    if (currentSize !== prevTagsSizeRef.current) {
      const sorted = Array.from(selectedTags).sort();
      const serialized = JSON.stringify(sorted);
      if (serialized !== tagsSerializedRef.current) {
        tagsSerializedRef.current = serialized;
        setTagsSerialized(serialized);
        prevTagsSizeRef.current = currentSize;
      }
    } else {
      const sorted = Array.from(selectedTags).sort();
      const serialized = JSON.stringify(sorted);
      if (serialized !== tagsSerializedRef.current) {
        tagsSerializedRef.current = serialized;
        setTagsSerialized(serialized);
      }
    }
  }, [showAllTags, selectedTags]);

  // Convert serialized strings to arrays - use refs to cache actual array references
  // This ensures React Query sees the exact same reference when values haven't changed
  const campaignIdsArrayRef = useRef<Id<"campaigns">[]>(EMPTY_CAMPAIGN_IDS);
  const campaignIdsSerializedCacheRef = useRef<string>("");

  const campaignIdsArray = useMemo(() => {
    if (showAllCampaigns || !campaignIdsSerialized) {
      if (campaignIdsSerializedCacheRef.current !== "") {
        campaignIdsArrayRef.current = EMPTY_CAMPAIGN_IDS;
        campaignIdsSerializedCacheRef.current = "";
      }
      return campaignIdsArrayRef.current;
    }
    if (campaignIdsSerialized !== campaignIdsSerializedCacheRef.current) {
      campaignIdsArrayRef.current = JSON.parse(
        campaignIdsSerialized,
      ) as Id<"campaigns">[];
      campaignIdsSerializedCacheRef.current = campaignIdsSerialized;
    }
    return campaignIdsArrayRef.current;
  }, [showAllCampaigns, campaignIdsSerialized]);

  const creatorIdsArrayRef = useRef<Id<"creators">[]>(EMPTY_CREATOR_IDS);
  const creatorIdsSerializedCacheRef = useRef<string>("");

  const creatorIdsArray = useMemo(() => {
    if (showAllCreators || !creatorIdsSerialized) {
      if (creatorIdsSerializedCacheRef.current !== "") {
        creatorIdsArrayRef.current = EMPTY_CREATOR_IDS;
        creatorIdsSerializedCacheRef.current = "";
      }
      return creatorIdsArrayRef.current;
    }
    if (creatorIdsSerialized !== creatorIdsSerializedCacheRef.current) {
      creatorIdsArrayRef.current = JSON.parse(
        creatorIdsSerialized,
      ) as Id<"creators">[];
      creatorIdsSerializedCacheRef.current = creatorIdsSerialized;
    }
    return creatorIdsArrayRef.current;
  }, [showAllCreators, creatorIdsSerialized]);

  const tagsArrayRef = useRef<string[]>(EMPTY_TAGS);
  const tagsSerializedCacheRef = useRef<string>("");

  const tagsArray = useMemo(() => {
    if (showAllTags || !tagsSerialized) {
      if (tagsSerializedCacheRef.current !== "") {
        tagsArrayRef.current = EMPTY_TAGS;
        tagsSerializedCacheRef.current = "";
      }
      return tagsArrayRef.current;
    }
    if (tagsSerialized !== tagsSerializedCacheRef.current) {
      tagsArrayRef.current = JSON.parse(tagsSerialized) as string[];
      tagsSerializedCacheRef.current = tagsSerialized;
    }
    return tagsArrayRef.current;
  }, [showAllTags, tagsSerialized]);

  // Prepare dateRange for queries (convert to timestamps if provided)
  // Use refs to cache the actual object reference
  const dateRangeSerialized = useMemo(() => {
    if (dateRange.startDate && dateRange.endDate) {
      const startTimestamp = new Date(dateRange.startDate).getTime();
      const endTimestamp = new Date(dateRange.endDate + "T23:59:59").getTime();
      return `${startTimestamp}-${endTimestamp}`;
    }
    return "";
  }, [dateRange.startDate, dateRange.endDate]);

  const dateRangeForQueryRef = useRef<
    { startDate: number; endDate: number } | undefined
  >(undefined);
  const dateRangeSerializedCacheRef = useRef<string>("");

  const dateRangeForQuery = useMemo(() => {
    if (!dateRangeSerialized) {
      if (dateRangeSerializedCacheRef.current !== "") {
        dateRangeForQueryRef.current = undefined;
        dateRangeSerializedCacheRef.current = "";
      }
      return dateRangeForQueryRef.current;
    }
    if (dateRangeSerialized !== dateRangeSerializedCacheRef.current) {
      const [startTimestamp, endTimestamp] = dateRangeSerialized
        .split("-")
        .map(Number);
      dateRangeForQueryRef.current = {
        startDate: startTimestamp,
        endDate: endTimestamp,
      };
      dateRangeSerializedCacheRef.current = dateRangeSerialized;
    }
    return dateRangeForQueryRef.current;
  }, [dateRangeSerialized]);

  // Use stable query parameters that only update when values actually change
  // This prevents React Query from seeing new object references on every render
  // Serialize arrays/objects for dependency tracking to avoid reference changes
  const campaignIdsKey = useMemo(
    () => JSON.stringify(campaignIdsArray),
    [campaignIdsArray],
  );
  const creatorIdsKey = useMemo(
    () => JSON.stringify(creatorIdsArray),
    [creatorIdsArray],
  );
  const tagsKey = useMemo(() => JSON.stringify(tagsArray), [tagsArray]);
  const dateRangeKey = useMemo(
    () => JSON.stringify(dateRangeForQuery),
    [dateRangeForQuery],
  );

  const campaignQueryParams = useMemo(
    () => ({
      campaignIds: campaignIdsArray,
      dateRange: dateRangeForQuery,
    }),
    [campaignIdsKey, dateRangeKey],
  );

  const creatorQueryParams = useMemo(
    () => ({
      creatorIds: creatorIdsArray,
      dateRange: dateRangeForQuery,
    }),
    [creatorIdsKey, dateRangeKey],
  );

  const tagQueryParams = useMemo(
    () => ({
      tags: tagsArray,
      dateRange: dateRangeForQuery,
    }),
    [tagsKey, dateRangeKey],
  );

  // Campaign analytics params
  const campaignAnalyticsParams = useMemo(
    () => ({
      campaignIds: campaignIdsArray,
      dateRange: dateRangeForQuery,
    }),
    [campaignIdsKey, dateRangeKey],
  );

  // Creator analytics params
  const creatorAnalyticsParams = useMemo(
    () => ({
      creatorIds: creatorIdsArray,
      dateRange: dateRangeForQuery,
    }),
    [creatorIdsKey, dateRangeKey],
  );

  // Tag analytics params
  const tagAnalyticsParams = useMemo(
    () => ({
      tags: tagsArray,
      dateRange: dateRangeForQuery,
    }),
    [tagsKey, dateRangeKey],
  );

  // Campaign leaderboard params
  const campaignLeaderboardParams = useMemo(
    () => ({
      campaignIds: campaignIdsArray,
      limit: 20,
      dateRange: dateRangeForQuery,
    }),
    [campaignIdsKey, dateRangeKey],
  );

  // Creator leaderboard params
  const creatorLeaderboardParams = useMemo(
    () => ({
      creatorIds: creatorIdsArray,
      limit: 20,
      dateRange: dateRangeForQuery,
    }),
    [creatorIdsKey, dateRangeKey],
  );

  // Tag leaderboard params
  const tagLeaderboardParams = useMemo(
    () => ({
      tags: tagsArray,
      limit: 20,
      dateRange: dateRangeForQuery,
    }),
    [tagsKey, dateRangeKey],
  );

  // Campaign top videos params
  const campaignTopVideosParams = useMemo(
    () => ({
      campaignIds: campaignIdsArray,
      limit: 5,
      dateRange: dateRangeForQuery,
    }),
    [campaignIdsKey, dateRangeKey],
  );

  // Creator top videos params
  const creatorTopVideosParams = useMemo(
    () => ({
      creatorIds: creatorIdsArray,
      limit: 5,
      dateRange: dateRangeForQuery,
    }),
    [creatorIdsKey, dateRangeKey],
  );

  // Tag top videos params
  const tagTopVideosParams = useMemo(
    () => ({
      tags: tagsArray,
      limit: 5,
      dateRange: dateRangeForQuery,
    }),
    [tagsKey, dateRangeKey],
  );

  // Campaign video project stats params
  const campaignVideoProjectStatsParams = useMemo(
    () => ({
      campaignIds: campaignIdsArray,
    }),
    [campaignIdsKey],
  );

  // Creator video project stats params
  const creatorVideoProjectStatsParams = useMemo(
    () => ({
      creatorIds: creatorIdsArray,
    }),
    [creatorIdsKey],
  );

  // Tag video project stats params
  const tagsVideoProjectStatsParams = useMemo(
    () => ({
      tags: tagsArray,
    }),
    [tagsKey],
  );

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
  const selectedCreators: CreatorWithNameFromQuery[] =
    allCreators?.filter((creator) => selectedCreatorIds.has(creator._id)) ?? [];

  // Conditional data queries based on filter mode - memoize enabled flags
  const campaignQueryEnabled = useMemo(
    () =>
      filterMode === "campaigns" &&
      (showAllCampaigns || campaignIdsArray.length > 0) &&
      isTeamMember,
    [filterMode, showAllCampaigns, campaignIdsArray.length, isTeamMember],
  );

  const {
    data: campaignData,
    isLoading: isCampaignDataLoading,
    isError: isCampaignDataError,
  } = useQuery({
    ...QUERY_CONFIG,
    enabled: campaignQueryEnabled,
    ...convexQuery(
      api.dashboard.getApprovedVideosForCampaigns,
      campaignQueryParams,
    ),
  });

  const creatorQueryEnabled = useMemo(
    () =>
      filterMode === "creators" &&
      (showAllCreators || creatorIdsArray.length > 0) &&
      isTeamMember,
    [filterMode, showAllCreators, creatorIdsArray.length, isTeamMember],
  );

  const {
    data: creatorData,
    isLoading: isCreatorDataLoading,
    isError: isCreatorDataError,
  } = useQuery({
    ...QUERY_CONFIG,
    enabled: creatorQueryEnabled,
    ...convexQuery(
      api.dashboard.getApprovedVideosForCreators,
      creatorQueryParams,
    ),
  });

  const tagQueryEnabled = useMemo(
    () =>
      filterMode === "tags" &&
      (showAllTags || tagsArray.length > 0) &&
      isTeamMember,
    [filterMode, showAllTags, tagsArray.length, isTeamMember],
  );

  const {
    data: tagData,
    isLoading: isTagDataLoading,
    isError: isTagDataError,
  } = useQuery({
    ...QUERY_CONFIG,
    enabled: tagQueryEnabled,
    ...convexQuery(api.dashboard.getApprovedVideosForTags, tagQueryParams),
  });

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

  // Progressive loading: only load analytics after main data has loaded
  const shouldLoadAnalytics = !isLoading && !!data;

  // Conditional analytics queries based on filter mode - memoize enabled flags
  const campaignAnalyticsEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "campaigns" &&
      (showAllCampaigns || campaignIdsArray.length > 0) &&
      isTeamMember,
    [
      shouldLoadAnalytics,
      filterMode,
      showAllCampaigns,
      campaignIdsArray.length,
      isTeamMember,
    ],
  );

  const { data: campaignAnalytics, isLoading: isCampaignAnalyticsLoading } =
    useQuery({
      ...QUERY_CONFIG,
      enabled: campaignAnalyticsEnabled,
      ...convexQuery(
        api.analytics.getMultipleCampaignsVideoAnalytics,
        campaignAnalyticsParams,
      ),
    });

  const creatorAnalyticsEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "creators" &&
      (showAllCreators || creatorIdsArray.length > 0) &&
      isTeamMember,
    [
      shouldLoadAnalytics,
      filterMode,
      showAllCreators,
      creatorIdsArray.length,
      isTeamMember,
    ],
  );

  const { data: creatorAnalytics, isLoading: isCreatorAnalyticsLoading } =
    useQuery({
      ...QUERY_CONFIG,
      enabled: creatorAnalyticsEnabled,
      ...convexQuery(
        api.analytics.getCreatorsVideoAnalytics,
        creatorAnalyticsParams,
      ),
    });

  const tagAnalyticsEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "tags" &&
      (showAllTags || tagsArray.length > 0) &&
      isTeamMember,
    [shouldLoadAnalytics, filterMode, showAllTags, tagsArray.length, isTeamMember],
  );

  const { data: tagAnalytics, isLoading: isTagAnalyticsLoading } = useQuery({
    ...QUERY_CONFIG,
    enabled: tagAnalyticsEnabled,
    ...convexQuery(api.analytics.getTagsVideoAnalytics, tagAnalyticsParams),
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

  // Conditional leaderboard queries - memoize enabled flags
  const campaignLeaderboardEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "campaigns" &&
      (showAllCampaigns || campaignIdsArray.length > 0) &&
      isTeamMember,
    [
      shouldLoadAnalytics,
      filterMode,
      showAllCampaigns,
      campaignIdsArray.length,
      isTeamMember,
    ],
  );

  const { data: campaignLeaderboard, isLoading: isCampaignLeaderboardLoading } =
    useQuery({
      ...QUERY_CONFIG,
      enabled: campaignLeaderboardEnabled,
      ...convexQuery(
        api.analytics.getMultipleCampaignsLeaderboard,
        campaignLeaderboardParams,
      ),
    });

  const creatorLeaderboardEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "creators" &&
      (showAllCreators || creatorIdsArray.length > 0) &&
      isTeamMember,
    [
      shouldLoadAnalytics,
      filterMode,
      showAllCreators,
      creatorIdsArray.length,
      isTeamMember,
    ],
  );

  const { data: creatorLeaderboard, isLoading: isCreatorLeaderboardLoading } =
    useQuery({
      ...QUERY_CONFIG,
      enabled: creatorLeaderboardEnabled,
      ...convexQuery(
        api.analytics.getCreatorsLeaderboard,
        creatorLeaderboardParams,
      ),
    });

  const tagLeaderboardEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "tags" &&
      (showAllTags || tagsArray.length > 0) &&
      isTeamMember,
    [shouldLoadAnalytics, filterMode, showAllTags, tagsArray.length, isTeamMember],
  );

  const { data: tagLeaderboard, isLoading: isTagLeaderboardLoading } = useQuery(
    {
      ...QUERY_CONFIG,
      enabled: tagLeaderboardEnabled,
      ...convexQuery(api.analytics.getTagsLeaderboard, tagLeaderboardParams),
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

  // Conditional top videos queries - memoize enabled flags
  const campaignTopVideosEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "campaigns" &&
      (showAllCampaigns || campaignIdsArray.length > 0) &&
      isTeamMember,
    [
      shouldLoadAnalytics,
      filterMode,
      showAllCampaigns,
      campaignIdsArray.length,
      isTeamMember,
    ],
  );

  const { data: campaignTopVideos, isLoading: isCampaignTopVideosLoading } =
    useQuery({
      ...QUERY_CONFIG,
      enabled: campaignTopVideosEnabled,
      ...convexQuery(
        api.analytics.getMultipleCampaignsTopVideos,
        campaignTopVideosParams,
      ),
    });

  const creatorTopVideosEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "creators" &&
      (showAllCreators || creatorIdsArray.length > 0) &&
      isTeamMember,
    [
      shouldLoadAnalytics,
      filterMode,
      showAllCreators,
      creatorIdsArray.length,
      isTeamMember,
    ],
  );

  const { data: creatorTopVideos, isLoading: isCreatorTopVideosLoading } =
    useQuery({
      ...QUERY_CONFIG,
      enabled: creatorTopVideosEnabled,
      ...convexQuery(
        api.analytics.getCreatorsTopVideos,
        creatorTopVideosParams,
      ),
    });

  const tagTopVideosEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "tags" &&
      (showAllTags || tagsArray.length > 0) &&
      isTeamMember,
    [shouldLoadAnalytics, filterMode, showAllTags, tagsArray.length, isTeamMember],
  );

  const { data: tagTopVideos, isLoading: isTagTopVideosLoading } = useQuery({
    ...QUERY_CONFIG,
    enabled: tagTopVideosEnabled,
    ...convexQuery(api.analytics.getTagsTopVideos, tagTopVideosParams),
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

  // Video project stats queries - memoize enabled flags
  const campaignVideoProjectStatsEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "campaigns" &&
      (showAllCampaigns || campaignIdsArray.length > 0) &&
      isTeamMember,
    [
      shouldLoadAnalytics,
      filterMode,
      showAllCampaigns,
      campaignIdsArray.length,
      isTeamMember,
    ],
  );

  const {
    data: campaignVideoProjectStats,
    isLoading: isCampaignVideoProjectStatsLoading,
  } = useQuery({
    ...QUERY_CONFIG,
    enabled: campaignVideoProjectStatsEnabled,
    ...convexQuery(
      api.dashboard.getCampaignsVideoProjectStats,
      campaignVideoProjectStatsParams,
    ),
  });

  const creatorVideoProjectStatsEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "creators" &&
      creatorIdsArray.length > 0 &&
      isTeamMember,
    [shouldLoadAnalytics, filterMode, creatorIdsArray.length, isTeamMember],
  );

  const {
    data: creatorVideoProjectStats,
    isLoading: isCreatorVideoProjectStatsLoading,
  } = useQuery({
    ...QUERY_CONFIG,
    enabled: creatorVideoProjectStatsEnabled,
    ...convexQuery(
      api.dashboard.getCreatorVideoProjectStats,
      creatorVideoProjectStatsParams,
    ),
  });

  const tagsVideoProjectStatsEnabled = useMemo(
    () =>
      shouldLoadAnalytics &&
      filterMode === "tags" &&
      tagsArray.length > 0 &&
      isTeamMember,
    [shouldLoadAnalytics, filterMode, tagsArray.length, isTeamMember],
  );

  const {
    data: tagsVideoProjectStats,
    isLoading: isTagsVideoProjectStatsLoading,
  } = useQuery({
    ...QUERY_CONFIG,
    enabled: tagsVideoProjectStatsEnabled,
    ...convexQuery(
      api.dashboard.getTagsVideoProjectStats,
      tagsVideoProjectStatsParams,
    ),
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

  // Process data for charts using extracted hook
  const chartData = useChartData(
    analyticsData as Parameters<typeof useChartData>[0],
  );

  const hasVideoAnalytics =
    ((analyticsData as { platforms?: unknown[] })?.platforms?.length ?? 0) > 0;

  // Check if we have any selections based on filter mode
  const hasSelections =
    filterMode === "campaigns"
      ? showAllCampaigns || campaignIdsArray.length > 0
      : filterMode === "creators"
        ? showAllCreators || creatorIdsArray.length > 0
        : showAllTags || tagsArray.length > 0;

  // Early returns after all hooks
  if (isUserLoading) {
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

  // Now we can safely use data since we've checked it above
  // Type assertion: all three query types return the same structure
  const typedData = data as {
    videos: DashboardVideo[];
    creators: CreatorWithNameFromDashboard[];
    campaigns: Doc<"campaigns">[];
    contracts: Doc<"creatorContracts">[];
    videoToContractMap: Record<string, string>;
    contractToCreatorMap: Record<string, string>;
  };
  const videos = typedData.videos;
  const creators = typedData.creators;
  const campaigns = typedData.campaigns;
  const contracts = typedData.contracts;
  const videoToContractMap = typedData.videoToContractMap;
  const contractToCreatorMap = typedData.contractToCreatorMap;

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

  // Calculate cost using extracted utility
  const costResult = calculateCost(
    videos as Video[],
    contracts,
    campaigns,
    videoToContractMap,
  );

  // Create a map of creator info for display
  const creatorMap = new Map<string, CreatorWithNameFromDashboard>(
    creators.map((c: CreatorWithNameFromDashboard) => [c._id as string, c]),
  );

  // Get selected campaigns for display
  const selectedCampaigns: CampaignWithApp[] =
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
            <DateRangeFilter
              startDate={dateRange.startDate}
              endDate={dateRange.endDate}
              onStartDateChange={(date) =>
                setDateRange((prev) => ({ ...prev, startDate: date }))
              }
              onEndDateChange={(date) =>
                setDateRange((prev) => ({ ...prev, endDate: date }))
              }
              onClear={() => setDateRange({ startDate: "", endDate: "" })}
            />

            {/* Filter Mode Selector */}
            <Filters
              filterMode={filterMode}
              onFilterModeChange={setFilterMode}
              showAllCampaigns={showAllCampaigns}
              onShowAllCampaignsChange={(show) => {
                setShowAllCampaigns(show);
                if (show) {
                  setSelectedCampaignIds(new Set());
                }
              }}
              selectedCampaigns={selectedCampaigns}
              availableCampaigns={availableCampaigns}
              onAddCampaign={handleAddCampaign}
              onRemoveCampaign={handleRemoveCampaign}
              isPopoverOpen={isPopoverOpen}
              onPopoverOpenChange={setIsPopoverOpen}
              showAllCreators={showAllCreators}
              onShowAllCreatorsChange={(show) => {
                setShowAllCreators(show);
                if (show) {
                  setSelectedCreatorIds(new Set());
                }
              }}
              selectedCreators={selectedCreators}
              availableCreators={availableCreators}
              creatorSearchQuery={creatorSearchQuery}
              onCreatorSearchQueryChange={setCreatorSearchQuery}
              onAddCreator={handleAddCreator}
              onRemoveCreator={handleRemoveCreator}
              isCreatorsLoading={isCreatorsLoading}
              showAllTags={showAllTags}
              onShowAllTagsChange={(show) => {
                setShowAllTags(show);
                if (show) {
                  setSelectedTags(new Set());
                }
              }}
              selectedTags={selectedTags}
              availableTags={availableTags}
              onToggleTag={handleToggleTag}
            />
          </div>

          {/* Stats Section */}
          <StatsCards
            totalViews={totalViews}
            totalVideos={totalVideos}
            uniqueCreatorsCount={uniqueCreatorsCount}
            cost={costResult.cost}
            predefinedCpm={costResult.predefinedCpm}
            hasChallengeCampaigns={costResult.hasChallengeCampaigns}
            hasNonChallengeCampaigns={costResult.hasNonChallengeCampaigns}
            costBreakdown={costResult.costBreakdown}
          />

          {/* Video Analytics Charts */}
          <AnalyticsCharts
            isLoading={isAnalyticsLoading}
            hasVideoAnalytics={hasVideoAnalytics}
            chartData={chartData}
            platforms={
              (analyticsData as { platforms?: PlatformData[] })?.platforms as
              | PlatformData[]
              | undefined
            }
          />

          {/* Top Videos */}
          <TopVideos
            isLoading={isTopVideosLoading}
            videos={
              (
                topVideosData as {
                  videos?: Array<{
                    videoId: string;
                    rank: number;
                    views: number;
                    medianMultiplier: number;
                    title?: string;
                    url: string;
                    platform: string;
                    creator: { name: string; followers: number };
                  }>;
                }
              )?.videos as
              | Array<{
                videoId: string;
                rank: number;
                views: number;
                medianMultiplier: number;
                title?: string;
                url: string;
                platform: string;
                creator: { name: string; followers: number };
              }>
              | undefined
            }
          />

          {/* Leaderboard */}
          <Leaderboard
            isLoading={isLeaderboardLoading}
            creators={
              leaderboardData as Parameters<typeof Leaderboard>[0]["creators"]
            }
          />

          {/* Video Project Stats Table */}
          {(filterMode === "campaigns" ||
            filterMode === "creators" ||
            filterMode === "tags") && (
              <VideoProjectStatsTable
                isLoading={isVideoProjectStatsLoading}
                stats={
                  videoProjectStatsData as Parameters<
                    typeof VideoProjectStatsTable
                  >[0]["stats"]
                }
              />
            )}

          {/* Videos Table */}
          <VideosTable
            videos={videos}
            videoToContractMap={videoToContractMap}
            contractToCreatorMap={contractToCreatorMap}
            creatorMap={creatorMap}
          />
        </div>
      </div>
    </TooltipProvider>
  );
}
