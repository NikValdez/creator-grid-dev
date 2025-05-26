import { Info, Loader2, Plus, Search, X } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { CountryDropdown } from "@/components/CountryDropdown";
import { Input } from "@/components/ui/input";
import PlatformIcon from "@/components/PlatformIcon";
import { Slider } from "@/components/ui/slider";
import { api } from "@cvx/_generated/api";
import { createFileRoute } from "@tanstack/react-router";
import { useAction } from "convex/react";
import { useToast } from "@/components/ui/use-toast";

interface FilterState {
  minViews: string;
  maxViews?: string;
  followersCount: string;
  maxFollowers?: string;
  datePosted: string;
  keywords: string;
  keywordEntries: Array<{ keyword: string; operator?: "AND" | "OR" }>;
  countries: string[];
}

interface TikTokContent {
  duration: number;
  video_url: string;
  create_time: number;
  is_sponsored: boolean;
  id: string;
  engagement_rate: number;
  is_tiktok_shop: boolean;
  views: number;
  likes: number;
  desc: string;
}

interface TikTokCreator {
  video_count: number;
  total_likes: number;
  follower_count: number;
  instagram_id: string;
  nickname: string;
  bio: string;
  username: string;
  youtube_channel_id: string;
  instagram_exist: boolean;
  youtube_exist: boolean;
  email: string;
  profile_picture: string;
  country: string;
  average_engagement_rate: number;
  average_views: number;
  last_posted_at: number;
  contents?: TikTokContent[];
}

interface SearchResults {
  creators: TikTokCreator[];
  pagination: {
    currentPage: number;
    hasMore: boolean;
    totalResults: number;
  };
}

interface SearchParams {
  page?: number;
  minViews: string;
  maxViews?: string;
  followersCount: string;
  maxFollowers?: string;
  datePosted: string;
  keywords: string;
  keywordGroups: string[][];
  countries: string[];
}

// Development mode toggle
const USE_MOCK_DATA = false;

const MOCK_DATA: SearchResults = {
  creators: [
    {
      video_count: 1114,
      total_likes: 384144033,
      follower_count: 3752594,
      instagram_id: "samrosauvage",
      nickname: "s a m r o",
      bio: '🎶\n📧 hello@gobam.berlin 📧\npre-save our single "vivid dreams"\n⬇️⬇️⬇️',
      username: "samrosauvage",
      youtube_channel_id: "",
      instagram_exist: true,
      youtube_exist: false,
      email: "hello@gobam.berlin",
      profile_picture:
        "https://p16-common-va.tiktokcdn-us.com/tos-maliva-avt-0068/7970ea29f608fc77f1f9cc034afad336~tplv-tiktokx-cropcenter-q:1080:1080:q70.heic",
      country: "DE",
      average_engagement_rate: 10,
      average_views: 2993339,
      last_posted_at: 1746476181,
      contents: [
        {
          duration: 31,
          video_url:
            "https://api16-normal-c-useast1a.tiktokv.com/aweme/v1/play/?video_id=v24044gl0000cuigvinog65ikgj87d7g",
          create_time: 1738870781,
          is_sponsored: false,
          id: "7468393126256725270",
          engagement_rate: 11.26,
          is_tiktok_shop: false,
          views: 4948655,
          likes: 557116,
          desc: "cooking with chiawaaaa ",
        },
      ],
    },
    {
      video_count: 363,
      total_likes: 35633468,
      follower_count: 2720262,
      instagram_id: "",
      nickname: "Renan Carneiro",
      bio: "📧eusourenancarneiro@gmail.com\n\nMY NEW INSTAGRAM ⤵️",
      username: "eusourenancarneiro",
      youtube_channel_id: "",
      instagram_exist: false,
      youtube_exist: false,
      email: "eusourenancarneiro@gmail.com",
      profile_picture:
        "https://p16-common-va.tiktokcdn-us.com/tos-maliva-avt-0068/a23e791fa1ab55feca204497aeca87d6~tplv-tiktokx-cropcenter-q:1080:1080:q70.heic",
      country: "BR",
      average_engagement_rate: 1,
      average_views: 1089711,
      last_posted_at: 1746467476,
      contents: [
        {
          duration: 61,
          video_url:
            "https://api16-normal-useast5.tiktokv.us/aweme/v1/play/?video_id=v09044g40000cv9lhu7og65vkaddke0g",
          create_time: 1741904226,
          is_sponsored: false,
          id: "7481421647182974214",
          engagement_rate: 0.98,
          is_tiktok_shop: false,
          views: 5044819,
          likes: 49685,
          desc: "How to save cooking gas ",
        },
      ],
    },
    {
      video_count: 902,
      total_likes: 404443167,
      follower_count: 15228091,
      instagram_id: "albert_cancook",
      nickname: "albert_cancook",
      bio: "📍LA, 🇺🇸\n\niamalbertcancook@gmail.com",
      username: "albert_cancook",
      youtube_channel_id: "UC0NkSnlCOhoODbykzZwpiDw",
      instagram_exist: true,
      youtube_exist: true,
      email: "albert@juggernautmp.com",
      profile_picture:
        "https://p16.tiktokcdn-us.com/tos-useast5-avt-0068-tx/7314221127629275179~tplv-tiktokx-cropcenter-q:1080:1080:q70.heic",
      country: "US",
      average_engagement_rate: 5,
      average_views: 1548124,
      last_posted_at: 1747842636,
      contents: [
        {
          duration: 56,
          video_url:
            "https://api16-normal-useast5.tiktokv.us/aweme/v1/play/?video_id=v09044g40000cv9lhu7og65vkaddke0g",
          create_time: 1741904226,
          is_sponsored: false,
          id: "7481421647182974214",
          engagement_rate: 6.5,
          is_tiktok_shop: false,
          views: 2548124,
          likes: 165628,
          desc: "Easy cooking hack you need to try! 🔥",
        },
      ],
    },
  ],
  pagination: {
    currentPage: 1,
    hasMore: true,
    totalResults: 84,
  },
};

// Add this helper function near the top of the file, before the Route component
function convertToJpeg(url: string): string {
  // Convert HEIC URLs to JPEG format
  return url.replace(/\.heic($|\?)/, ".jpeg$1");
}

// Progressive Video Loading Component
interface ProgressiveVideoProps
  extends React.VideoHTMLAttributes<HTMLVideoElement> {
  src: string;
  index: number;
  className?: string;
}

function ProgressiveVideo({
  src,
  index,
  className,
  ...props
}: ProgressiveVideoProps) {
  const [shouldLoad, setShouldLoad] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Delay video loading based on index (top videos load first)
    const timer = setTimeout(() => {
      setShouldLoad(true);
    }, index * 200); // 200ms delay between each video

    return () => clearTimeout(timer);
  }, [index]);

  const handleLoadStart = () => {
    setIsLoading(true);
  };

  const handleCanPlay = () => {
    setIsLoading(false);
  };

  if (!shouldLoad) {
    return (
      <div className={`${className} flex items-center justify-center bg-muted`}>
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="relative">
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted z-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}
      <video
        src={src}
        className={className}
        onLoadStart={handleLoadStart}
        onCanPlay={handleCanPlay}
        {...props}
      />
    </div>
  );
}

interface CacheEntry {
  results: SearchResults;
  filters: FilterState;
}

interface ViewRange {
  value: number;
  label: string;
}

interface FollowerRange {
  value: number;
  label: string;
}

export const Route = createFileRoute("/_app/_auth/dashboard/_layout/ideas")({
  component: Ideas,
  beforeLoad: () => ({
    title: "Find Trending Content",
    headerTitle: "Find Trending Content",
    headerDescription: "Discover high-performing TikTok videos in your niche",
  }),
});

export default function Ideas() {
  const viewRanges: ViewRange[] = [
    { value: 0, label: "0" },
    { value: 1000, label: "1K" },
    { value: 5000, label: "5K" },
    { value: 10000, label: "10K" },
    { value: 50000, label: "50K" },
    { value: 100000, label: "100K" },
    { value: 500000, label: "500K" },
    { value: 1000000, label: "1M" },
    { value: 5000000, label: "5M" },
    { value: 10000000, label: "10M" },
    { value: 50000000, label: "50M" },
    { value: 100000000, label: "100M" },
    { value: 500000000, label: "500M" },
  ];

  const followerRanges: FollowerRange[] = [
    { value: 0, label: "0" },
    { value: 1000, label: "1K" },
    { value: 10000, label: "10K" },
    { value: 50000, label: "50K" },
    { value: 100000, label: "100K" },
    { value: 500000, label: "500K" },
    { value: 1000000, label: "1M" },
    { value: 5000000, label: "5M" },
    { value: 10000000, label: "10M" },
    { value: 50000000, label: "50M" },
    { value: 100000000, label: "100M" },
  ];

  const [filters, setFilters] = useState<FilterState>({
    minViews: "any",
    maxViews: "any",
    followersCount: "any",
    maxFollowers: "any",
    datePosted: "any",
    keywords: "",
    keywordEntries: [{ keyword: "" }],
    countries: [],
  });

  const { toast } = useToast();

  const [results, setResults] = useState<SearchResults | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  // Cache to store results by page number and filters
  const [cachedResults, setCachedResults] = useState<
    Record<number, CacheEntry>
  >({});

  const executeSearch = useAction(api.discover_content.searchVideos);

  // Helper function to convert keywordEntries to API format
  const convertToKeywordGroups = (
    entries: Array<{ keyword: string; operator?: "AND" | "OR" }>,
  ): string[][] => {
    if (
      entries.length === 0 ||
      entries.every((entry) => !entry.keyword.trim())
    ) {
      return [];
    }

    const groups: string[][] = [];
    let currentGroup: string[] = [];

    entries.forEach((entry, index) => {
      if (entry.keyword.trim()) {
        currentGroup.push(entry.keyword.trim().toLowerCase());

        // If this is the last entry or the next operator is OR, close the current group
        if (index === entries.length - 1 || entries[index].operator === "OR") {
          if (currentGroup.length > 0) {
            groups.push([...currentGroup]);
            currentGroup = [];
          }
        }
      }
    });

    return groups;
  };

  // Helper functions for keyword management
  const addKeywordEntry = () => {
    const newEntries = [...filters.keywordEntries];
    const lastEntry = newEntries[newEntries.length - 1];

    // Add operator to the last entry if it doesn't have one
    if (lastEntry && lastEntry.keyword.trim() && !lastEntry.operator) {
      lastEntry.operator = "AND";
    }

    // Add new empty keyword entry
    newEntries.push({ keyword: "" });

    handleFilterChange({
      ...filters,
      keywordEntries: newEntries,
    });
  };

  const updateKeywordEntry = (
    index: number,
    field: "keyword" | "operator",
    value: string,
  ) => {
    const newEntries = [...filters.keywordEntries];
    if (field === "keyword") {
      newEntries[index].keyword = value;
    } else {
      newEntries[index].operator = value as "AND" | "OR";
    }

    handleFilterChange({
      ...filters,
      keywordEntries: newEntries,
    });
  };

  const removeKeywordEntry = (index: number) => {
    if (filters.keywordEntries.length > 1) {
      const newEntries = filters.keywordEntries.filter((_, i) => i !== index);
      // Remove operator from the last entry if it exists
      if (newEntries.length > 0) {
        newEntries[newEntries.length - 1].operator = undefined;
      }

      handleFilterChange({
        ...filters,
        keywordEntries: newEntries,
      });
    }
  };

  const handleSearch = async (page: number = 1) => {
    setIsLoading(true);
    try {
      if (USE_MOCK_DATA) {
        // Simulate API delay
        await new Promise((resolve) => setTimeout(resolve, 1000));
        setResults(MOCK_DATA);
        setCachedResults({ 1: { results: MOCK_DATA, filters } });
        setCurrentPage(1);
      } else {
        const cachedEntry = cachedResults[page];
        if (
          cachedEntry &&
          JSON.stringify(cachedEntry.filters) === JSON.stringify(filters)
        ) {
          setResults(cachedEntry.results);
          setCurrentPage(page);
          setIsLoading(false);
          return;
        }

        const searchParams: SearchParams = {
          minViews: filters.minViews === "any" ? "0" : filters.minViews,
          maxViews: filters.maxViews === "any" ? undefined : filters.maxViews,
          followersCount:
            filters.followersCount === "any" ? "0" : filters.followersCount,
          maxFollowers:
            filters.maxFollowers === "any" ? undefined : filters.maxFollowers,
          datePosted: filters.datePosted,
          keywords: "",
          keywordGroups: convertToKeywordGroups(filters.keywordEntries),
          countries: filters.countries,
          page,
        };

        const response = await executeSearch(searchParams);

        setResults(response);
        setCachedResults((prev) => ({
          ...prev,
          [page]: { results: response, filters: { ...filters } },
        }));
        setCurrentPage(page);
      }
    } catch (error) {
      console.error("Search failed:", error);
      toast({
        title: "Search failed",
        description:
          "Something went wrong with the search, please try again later",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Clear cache when filters change
  const handleFilterChange = (newFilters: FilterState) => {
    setFilters(newFilters);
    setCachedResults({}); // Clear the cache when filters change
    setCurrentPage(1); // Reset to first page
  };

  const handleNextPage = () => {
    if (results?.pagination.hasMore) {
      handleSearch(currentPage + 1);
    }
  };

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      handleSearch(currentPage - 1);
    }
  };

  const formatNumber = (num: number) => {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + "M";
    }
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + "K";
    }
    return num.toString();
  };

  // Add this helper function near the other helper functions
  function formatPostingDate(timestamp: number): string {
    const date = new Date(timestamp * 1000); // Convert from seconds to milliseconds
    const now = new Date();
    const diffInMs = now.getTime() - date.getTime();
    const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24));

    if (diffInDays === 0) {
      return "Today";
    } else if (diffInDays === 1) {
      return "Yesterday";
    } else if (diffInDays < 7) {
      return `${diffInDays} days ago`;
    } else if (diffInDays < 30) {
      const weeks = Math.floor(diffInDays / 7);
      return `${weeks} week${weeks > 1 ? "s" : ""} ago`;
    } else if (diffInDays < 365) {
      const months = Math.floor(diffInDays / 30);
      return `${months} month${months > 1 ? "s" : ""} ago`;
    } else {
      const years = Math.floor(diffInDays / 365);
      return `${years} year${years > 1 ? "s" : ""} ago`;
    }
  }

  // Add this function after the other helper functions
  const handleClearFilters = () => {
    handleFilterChange({
      minViews: "any",
      maxViews: "any",
      followersCount: "any",
      maxFollowers: "any",
      datePosted: "any",
      keywords: "",
      keywordEntries: [{ keyword: "" }],
      countries: [],
    });
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-background p-6">
      <div className="mx-auto w-full max-w-5xl space-y-8">
        <div className="rounded-xl border border-border bg-card p-8">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <label className="text-sm font-medium text-primary">
                Views Range:{" "}
                {filters.minViews === "any" && filters.maxViews === "any"
                  ? "Any"
                  : `${filters.minViews} - ${filters.maxViews}`}
              </label>
              <Slider
                defaultValue={[0, viewRanges.length - 1]}
                min={0}
                max={viewRanges.length - 1}
                step={1}
                value={[
                  filters.minViews === "any"
                    ? 0
                    : Math.max(
                        0,
                        viewRanges.findIndex(
                          (r) =>
                            r.label.toLowerCase() ===
                            filters.minViews.toLowerCase(),
                        ),
                      ),
                  filters.maxViews === "any"
                    ? viewRanges.length - 1
                    : Math.max(
                        0,
                        viewRanges.findIndex(
                          (r) =>
                            r.label.toLowerCase() ===
                            filters.maxViews?.toLowerCase(),
                        ),
                      ),
                ]}
                onValueChange={(values) => {
                  const [minIndex, maxIndex] = values;
                  const minRange = viewRanges[minIndex];
                  const maxRange = viewRanges[maxIndex];

                  handleFilterChange({
                    ...filters,
                    minViews:
                      minIndex === 0 ? "any" : minRange.label.toLowerCase(),
                    maxViews:
                      maxIndex === viewRanges.length - 1
                        ? "any"
                        : maxRange.label.toLowerCase(),
                  });
                }}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Any</span>
                <span>1K</span>
                <span>10K</span>
                <span>100K</span>
                <span>1M</span>
                <span>10M</span>
                <span>100M</span>
              </div>
            </div>

            <div className="space-y-4">
              <label className="text-sm font-medium text-primary">
                Creator Size:{" "}
                {filters.followersCount === "any" &&
                filters.maxFollowers === "any"
                  ? "Any"
                  : `${filters.followersCount} - ${filters.maxFollowers}`}
              </label>
              <Slider
                defaultValue={[0, followerRanges.length - 1]}
                min={0}
                max={followerRanges.length - 1}
                step={1}
                value={[
                  filters.followersCount === "any"
                    ? 0
                    : Math.max(
                        0,
                        followerRanges.findIndex(
                          (r) =>
                            r.label.toLowerCase() ===
                            filters.followersCount.toLowerCase(),
                        ),
                      ),
                  filters.maxFollowers === "any"
                    ? followerRanges.length - 1
                    : Math.max(
                        0,
                        followerRanges.findIndex(
                          (r) =>
                            r.label.toLowerCase() ===
                            filters.maxFollowers?.toLowerCase(),
                        ),
                      ),
                ]}
                onValueChange={(values) => {
                  const [minIndex, maxIndex] = values;
                  const minRange = followerRanges[minIndex];
                  const maxRange = followerRanges[maxIndex];

                  handleFilterChange({
                    ...filters,
                    followersCount:
                      minIndex === 0 ? "any" : minRange.label.toLowerCase(),
                    maxFollowers:
                      maxIndex === followerRanges.length - 1
                        ? "any"
                        : maxRange.label.toLowerCase(),
                  });
                }}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Any</span>
                <span>1K</span>
                <span>10K</span>
                <span>100K</span>
                <span>1M</span>
                <span>10M</span>
                <span>100M</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-primary">
                Date Posted
              </label>
              <Select
                value={filters.datePosted}
                onValueChange={(value) =>
                  handleFilterChange({ ...filters, datePosted: value })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select time period" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any</SelectItem>
                  <SelectItem value="3days">Within 3 days</SelectItem>
                  <SelectItem value="7days">Within 7 days</SelectItem>
                  <SelectItem value="30days">Within 30 days</SelectItem>
                  <SelectItem value="3months">Within 3 months</SelectItem>
                  <SelectItem value="6months">Within 6 months</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1">
                <label className="text-sm font-medium text-primary">
                  Countries
                </label>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="max-w-xs">
                        This refers to the creator's account region. The account
                        region is initially set based on the time and place of
                        registration (i.e., the location of the creator's
                        phone).
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
              <CountryDropdown
                selected={filters.countries}
                onChange={(selected) =>
                  handleFilterChange({ ...filters, countries: selected })
                }
              />
            </div>
          </div>

          <div className="mt-8 space-y-4">
            <label className="text-sm font-medium text-primary">Keywords</label>

            <div className="space-y-3">
              {filters.keywordEntries.map((entry, index) => (
                <div key={index} className="flex items-center gap-2">
                  {/* Keyword input */}
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Enter keyword"
                      value={entry.keyword}
                      onChange={(e) =>
                        updateKeywordEntry(index, "keyword", e.target.value)
                      }
                      className="pl-9"
                    />
                  </div>

                  {/* AND/OR dropdown (only show if not the last entry) */}
                  {index < filters.keywordEntries.length - 1 && (
                    <Select
                      value={entry.operator || "AND"}
                      onValueChange={(value) =>
                        updateKeywordEntry(index, "operator", value)
                      }
                    >
                      <SelectTrigger className="w-20">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="AND">AND</SelectItem>
                        <SelectItem value="OR">OR</SelectItem>
                      </SelectContent>
                    </Select>
                  )}

                  {/* Add/Remove buttons */}
                  <div className="flex gap-1">
                    {index === filters.keywordEntries.length - 1 ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={addKeywordEntry}
                        disabled={!entry.keyword.trim()}
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => removeKeywordEntry(index)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Preview of search logic */}
            {filters.keywordEntries.some((entry) => entry.keyword.trim()) && (
              <div className="p-3 bg-muted rounded-lg">
                <span className="text-sm text-muted-foreground">
                  Search for:{" "}
                </span>
                <span className="text-sm">
                  {filters.keywordEntries
                    .filter((entry) => entry.keyword.trim())
                    .map((entry, index, filteredEntries) => (
                      <span key={index}>
                        "{entry.keyword.trim()}"
                        {index < filteredEntries.length - 1 && (
                          <span className="mx-2 font-medium">
                            {entry.operator || "AND"}
                          </span>
                        )}
                      </span>
                    ))}
                </span>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Use AND to find videos containing all keywords, OR to find videos
              containing any of the keywords.
            </p>
          </div>

          <div className="mt-8 flex justify-end space-x-4">
            <Button variant="outline" onClick={() => handleClearFilters()}>
              Clear All
            </Button>
            <Button
              variant="default"
              onClick={() => handleSearch()}
              disabled={
                !filters.keywordEntries.some((entry) => entry.keyword.trim()) ||
                isLoading
              }
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Searching...
                </>
              ) : filters.keywordEntries.some((entry) =>
                  entry.keyword.trim(),
                ) ? (
                "Find Videos"
              ) : (
                "Add Keywords"
              )}
            </Button>
          </div>
        </div>

        {/* Results Section */}
        {results ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">
                Found {results.pagination.totalResults} videos
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {results.creators.map((creator, index) => (
                <div
                  key={creator.username}
                  className="rounded-xl border border-border bg-card overflow-hidden animate-in fade-in-0 slide-in-from-bottom-4"
                  style={{
                    animationDelay: `${index * 100}ms`,
                    animationDuration: "500ms",
                    animationFillMode: "both",
                  }}
                >
                  <div className="p-6">
                    <div className="flex items-start gap-4">
                      <img
                        src={convertToJpeg(creator.profile_picture)}
                        alt={creator.nickname}
                        className="h-16 w-16 rounded-full object-cover bg-muted"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.onerror = null;
                          target.src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(creator.nickname)}`;
                        }}
                      />
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate">
                          {creator.nickname}
                        </h3>
                        <p className="text-sm text-muted-foreground truncate">
                          @{creator.username}
                        </p>
                        <div className="mt-2 flex items-center gap-4 text-sm">
                          <span>
                            {formatNumber(creator.follower_count)} followers
                          </span>
                          <span>
                            {creator.average_engagement_rate}% engagement
                          </span>
                        </div>
                      </div>
                    </div>

                    {creator.bio && (
                      <p className="mt-4 text-sm text-muted-foreground line-clamp-2">
                        {creator.bio}
                      </p>
                    )}

                    {creator.contents && creator.contents[0] && (
                      <div className="mt-4 space-y-2">
                        <div className="rounded-lg bg-black overflow-hidden">
                          <div className="aspect-[9/16] w-full max-w-[300px] mx-auto relative">
                            <ProgressiveVideo
                              src={creator.contents[0].video_url}
                              index={index}
                              className="w-full h-full object-contain"
                              preload="auto"
                              controls
                              playsInline
                            />
                          </div>
                          <div className="p-4 bg-card">
                            <p className="text-sm line-clamp-2">
                              {creator.contents[0].desc}
                            </p>
                            <div className="mt-2 flex items-center gap-4 text-sm">
                              <span>
                                {formatNumber(creator.contents[0].views)} views
                              </span>
                              <span>
                                {formatNumber(creator.contents[0].likes)} likes
                              </span>
                              <span>
                                {creator.contents[0].engagement_rate}%
                                engagement
                              </span>
                            </div>
                            <div className="mt-2 text-xs text-muted-foreground">
                              Posted{" "}
                              {formatPostingDate(
                                creator.contents[0].create_time,
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="mt-4 flex items-center gap-2">
                      {(() => {
                        const content = creator.contents?.[0];
                        return content?.id ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              window.open(
                                `https://www.tiktok.com/@${creator.username}/video/${content.id}`,
                                "_blank",
                              )
                            }
                          >
                            <PlatformIcon platform="tiktok" />
                            <span className="ml-2">View on TikTok</span>
                          </Button>
                        ) : null;
                      })()}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          window.open(
                            `https://tiktok.com/@${creator.username}`,
                            "_blank",
                          )
                        }
                      >
                        View Profile
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {results.pagination.hasMore && (
              <div className="flex justify-center mt-8 gap-4">
                <Button
                  variant="outline"
                  onClick={handlePreviousPage}
                  disabled={currentPage === 1 || isLoading}
                >
                  Previous
                </Button>
                <span className="flex items-center px-4 text-sm text-muted-foreground">
                  Page {currentPage}
                </span>
                <Button
                  variant="outline"
                  onClick={handleNextPage}
                  disabled={!results.pagination.hasMore || isLoading}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card p-8 text-center space-y-4">
            {isLoading ? (
              <>
                <div className="flex justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
                <p className="text-lg text-primary">Searching for videos...</p>
                <p className="text-muted-foreground">
                  We're analyzing thousands of TikTok videos to find the best
                  matches for your criteria
                </p>
              </>
            ) : (
              <>
                <p className="text-lg text-primary">No videos found yet</p>
                <p className="text-muted-foreground">
                  Set your criteria above to discover trending content in your
                  niche
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
