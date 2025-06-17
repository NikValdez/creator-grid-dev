import { Loader2, Search } from "lucide-react";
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
import { memo, useCallback, useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PlatformIcon from "@/components/Generic/PlatformIcon";
import { api } from "@cvx/_generated/api";
import { useAction } from "convex/react";
import { useToast } from "@/components/ui/use-toast";

interface Video {
  id: string;
  userHandle: string;
  userFollowers: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  hashtags: string[];
  description: string;
  url: string;
  thumbnailUrl: string;
  createdAt: string;
  platform: "tiktok" | "instagram" | "youtube";
}

interface PaginationResponse {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

interface TopYappersResponse {
  data: Video[];
  pagination: PaginationResponse;
}

// Move getDefaultValues outside component to make it stable
const getDefaultValues = (type: string): { label: string; value: number }[] => {
  switch (type) {
    case "views":
      return [
        { label: "1K", value: 1000 },
        { label: "10K", value: 10000 },
        { label: "100K", value: 100000 },
        { label: "1M", value: 1000000 },
        { label: "10M", value: 10000000 },
      ];
    case "followers":
      return [
        { label: "1K", value: 1000 },
        { label: "10K", value: 10000 },
        { label: "100K", value: 100000 },
        { label: "1M", value: 1000000 },
        { label: "10M", value: 10000000 },
      ];
    case "likes":
      return [
        { label: "100", value: 100 },
        { label: "1K", value: 1000 },
        { label: "10K", value: 10000 },
        { label: "100K", value: 100000 },
        { label: "1M", value: 1000000 },
      ];
    case "comments":
      return [
        { label: "10", value: 10 },
        { label: "100", value: 100 },
        { label: "1K", value: 1000 },
        { label: "10K", value: 10000 },
        { label: "100K", value: 100000 },
      ];
    case "shares":
      return [
        { label: "10", value: 10 },
        { label: "100", value: 100 },
        { label: "1K", value: 1000 },
        { label: "10K", value: 10000 },
        { label: "100K", value: 100000 },
      ];
    default:
      return [];
  }
};

export default function FindTrendingContent() {
  // Separate state for each filter to prevent unnecessary re-renders
  const [minViews, setMinViews] = useState<number | null>(null);
  const [maxViews, setMaxViews] = useState<number | null>(null);
  const [followersCount, setFollowersCount] = useState<number | null>(null);
  const [maxFollowers, setMaxFollowers] = useState<number | null>(null);
  const [likesMin, setLikesMin] = useState<number | null>(null);
  const [likesMax, setLikesMax] = useState<number | null>(null);
  const [commentsMin, setCommentsMin] = useState<number | null>(null);
  const [commentsMax, setCommentsMax] = useState<number | null>(null);
  const [sharesMin, setSharesMin] = useState<number | null>(null);
  const [sharesMax, setSharesMax] = useState<number | null>(null);
  const [hashtags, setHashtags] = useState<string>("");
  const [textSearch, setTextSearch] = useState<string>("");
  const [sortBy, setSortBy] = useState<
    "user_followers" | "views" | "shares" | "likes" | null
  >(null);
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  const { toast } = useToast();
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<TopYappersResponse | null>(null);

  const executeSearch = useAction(api.topyappers.getVideos);

  const getVideoId = (url: string, platform: Video["platform"]) => {
    switch (platform) {
      case "tiktok": {
        const tiktokMatch = url.match(/video\/(\d+)/);
        return tiktokMatch ? tiktokMatch[1] : null;
      }
      case "instagram": {
        const instagramMatch = url.match(/\/p\/([^/]+)/);
        return instagramMatch ? instagramMatch[1] : null;
      }
      case "youtube": {
        const youtubeMatch = url.match(/[?&]v=([^&]+)/);
        return youtubeMatch ? youtubeMatch[1] : null;
      }
      default:
        return null;
    }
  };

  const handleSearch = async (page: number = 1) => {
    setIsLoading(true);
    try {
      // Clean hashtags by removing # symbols and extra spaces
      const cleanedHashtags = hashtags
        ? hashtags
            .split(",")
            .map((tag: string) => tag.trim().replace(/^#/, ""))
            .filter((tag: string) => tag.length > 0)
            .join(",")
        : undefined;

      const response = await executeSearch({
        page,
        viewsMin: minViews ?? undefined,
        viewsMax: maxViews ?? undefined,
        userFollowersMin: followersCount ?? undefined,
        userFollowersMax: maxFollowers ?? undefined,
        likesMin: likesMin ?? undefined,
        likesMax: likesMax ?? undefined,
        commentsMin: commentsMin ?? undefined,
        commentsMax: commentsMax ?? undefined,
        sharesMin: sharesMin ?? undefined,
        sharesMax: sharesMax ?? undefined,
        hashtags: cleanedHashtags,
        textSearch: textSearch || undefined,
        sortBy: sortBy ?? undefined,
        sortOrder: sortOrder,
      });

      if (!response) {
        throw new Error("No response received from the API");
      }

      setResults(response);
      setCurrentPage(page);
      setPageInput(page.toString());
    } catch (error) {
      console.error("Search failed:", error);
      toast({
        title: "Search failed",
        description:
          error instanceof Error
            ? error.message
            : "Something went wrong with the search, please try again later",
        variant: "destructive",
      });
      // Reset results to null when there's an error
      setResults(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPagination = () => {
    setCurrentPage(1);
    setPageInput("1");
  };

  // Create memoized onChange functions to prevent unnecessary re-renders
  const handleViewsChange = useCallback(
    (min: number | null, max: number | null) => {
      setMinViews(min);
      setMaxViews(max);
      handleResetPagination();
    },
    [],
  );

  const handleFollowersChange = useCallback(
    (min: number | null, max: number | null) => {
      setFollowersCount(min);
      setMaxFollowers(max);
      handleResetPagination();
    },
    [],
  );

  const handleLikesChange = useCallback(
    (min: number | null, max: number | null) => {
      setLikesMin(min);
      setLikesMax(max);
      handleResetPagination();
    },
    [],
  );

  const handleCommentsChange = useCallback(
    (min: number | null, max: number | null) => {
      setCommentsMin(min);
      setCommentsMax(max);
      handleResetPagination();
    },
    [],
  );

  const handleSharesChange = useCallback(
    (min: number | null, max: number | null) => {
      setSharesMin(min);
      setSharesMax(max);
      handleResetPagination();
    },
    [],
  );

  const handleNextPage = () => {
    if (results && currentPage < results.pagination.totalPages) {
      handleSearch(currentPage + 1);
    }
  };

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      handleSearch(currentPage - 1);
    }
  };

  const handleJumpToPage = () => {
    const page = parseInt(pageInput);
    if (
      results &&
      page >= 1 &&
      page <= results.pagination.totalPages &&
      page !== currentPage
    ) {
      handleSearch(page);
    }
  };

  const handlePageInputChange = (value: string) => {
    // Allow only numbers
    const cleanValue = value.replace(/[^0-9]/g, "");
    setPageInput(cleanValue);
  };

  const handlePageInputKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleJumpToPage();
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

  const formatRatio = (views: number, followers: number) => {
    if (followers === 0) return "∞";
    const ratio = views / followers;
    if (ratio >= 1) {
      return ratio.toFixed(1) + "x";
    } else {
      return ratio.toFixed(2) + "x";
    }
  };

  const handleClearFilters = () => {
    setMinViews(null);
    setMaxViews(null);
    setFollowersCount(null);
    setMaxFollowers(null);
    setLikesMin(null);
    setLikesMax(null);
    setCommentsMin(null);
    setCommentsMax(null);
    setSharesMin(null);
    setSharesMax(null);
    setHashtags("");
    setTextSearch("");
    setSortBy(null);
    setSortOrder("desc");
    handleResetPagination();
  };

  const MinMaxInputs = memo(
    ({
      label,
      min,
      max,
      onChange,
      metricType,
    }: {
      label: string;
      min: number | null;
      max: number | null;
      onChange: (min: number | null, max: number | null) => void;
      metricType: "views" | "followers" | "likes" | "comments" | "shares";
    }) => {
      const [localMin, setLocalMin] = useState<string>(min?.toString() ?? "");
      const [localMax, setLocalMax] = useState<string>(max?.toString() ?? "");
      const [customMin, setCustomMin] = useState(() => {
        const defaultVals = getDefaultValues(metricType);
        return min !== null && !defaultVals.some((val) => val.value === min);
      });
      const [customMax, setCustomMax] = useState(() => {
        const defaultVals = getDefaultValues(metricType);
        return max !== null && !defaultVals.some((val) => val.value === max);
      });
      const [isFocused, setIsFocused] = useState(false);

      const defaultValues = useMemo(
        () => getDefaultValues(metricType),
        [metricType],
      );

      // Only update local state when props change and user is not actively editing
      useEffect(() => {
        if (!isFocused) {
          setLocalMin(min?.toString() ?? "");
          setLocalMax(max?.toString() ?? "");

          const minMatchesDefault =
            min !== null && defaultValues.some((val) => val.value === min);
          const maxMatchesDefault =
            max !== null && defaultValues.some((val) => val.value === max);

          setCustomMin(min !== null && !minMatchesDefault);
          setCustomMax(max !== null && !maxMatchesDefault);
        }
      }, [min, max, defaultValues, isFocused]);

      const handleMinChange = (value: string) => {
        // Allow only numbers and commas during typing
        const cleanValue = value.replace(/[^0-9,]/g, "");
        setLocalMin(cleanValue);
      };

      const handleMaxChange = (value: string) => {
        // Allow only numbers and commas during typing
        const cleanValue = value.replace(/[^0-9,]/g, "");
        setLocalMax(cleanValue);
      };

      const handleMinBlur = () => {
        setIsFocused(false);
        const cleanValue = localMin.replace(/,/g, "");
        const numValue = cleanValue === "" ? null : Number(cleanValue);
        if (numValue !== null && !isNaN(numValue)) {
          setLocalMin(numValue.toLocaleString());
        }
        onChange(numValue, max);
      };

      const handleMaxBlur = () => {
        setIsFocused(false);
        const cleanValue = localMax.replace(/,/g, "");
        const numValue = cleanValue === "" ? null : Number(cleanValue);
        if (numValue !== null && !isNaN(numValue)) {
          setLocalMax(numValue.toLocaleString());
        }
        onChange(min, numValue);
      };

      const handleMinFocus = () => {
        setIsFocused(true);
        // Remove commas when focusing for easier editing
        const numValue = localMin.replace(/,/g, "");
        setLocalMin(numValue);
      };

      const handleMaxFocus = () => {
        setIsFocused(true);
        // Remove commas when focusing for easier editing
        const numValue = localMax.replace(/,/g, "");
        setLocalMax(numValue);
      };

      const handleMinDropdownChange = (value: string) => {
        if (value === "none") {
          onChange(null, max);
          setLocalMin("");
        } else {
          const numValue = Number(value);
          onChange(numValue, max);
          setLocalMin(numValue.toLocaleString());
        }
      };

      const handleMaxDropdownChange = (value: string) => {
        if (value === "none") {
          onChange(min, null);
          setLocalMax("");
        } else {
          const numValue = Number(value);
          onChange(min, numValue);
          setLocalMax(numValue.toLocaleString());
        }
      };

      const handleCustomMinToggle = (checked: boolean) => {
        setCustomMin(checked);
        if (!checked) {
          // Reset to dropdown, clear current value
          onChange(null, max);
          setLocalMin("");
        }
      };

      const handleCustomMaxToggle = (checked: boolean) => {
        setCustomMax(checked);
        if (!checked) {
          // Reset to dropdown, clear current value
          onChange(min, null);
          setLocalMax("");
        }
      };

      return (
        <div className="space-y-2">
          <label className="text-sm font-medium text-primary">{label}</label>
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground">
                  Custom value
                </label>
                <input
                  type="checkbox"
                  checked={customMin}
                  onChange={(e) => handleCustomMinToggle(e.target.checked)}
                  className="h-3 w-3"
                />
              </div>
              {customMin ? (
                <Input
                  type="number"
                  placeholder="Min"
                  value={localMin}
                  onChange={(e) => handleMinChange(e.target.value)}
                  onBlur={handleMinBlur}
                  onFocus={handleMinFocus}
                  className="w-full"
                  min={0}
                />
              ) : (
                <Select
                  value={min?.toString() ?? "none"}
                  onValueChange={handleMinDropdownChange}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Min" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No min value</SelectItem>
                    {defaultValues.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={option.value.toString()}
                      >
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="flex items-center justify-center h-10">
              <span className="text-muted-foreground">to</span>
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground">
                  Custom value
                </label>
                <input
                  type="checkbox"
                  checked={customMax}
                  onChange={(e) => handleCustomMaxToggle(e.target.checked)}
                  className="h-3 w-3"
                />
              </div>
              {customMax ? (
                <Input
                  type="number"
                  placeholder="Max"
                  value={localMax}
                  onChange={(e) => handleMaxChange(e.target.value)}
                  onBlur={handleMaxBlur}
                  onFocus={handleMaxFocus}
                  className="w-full"
                  min={0}
                />
              ) : (
                <Select
                  value={max?.toString() ?? "none"}
                  onValueChange={handleMaxDropdownChange}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Max" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No max value</SelectItem>
                    {defaultValues.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={option.value.toString()}
                      >
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
        </div>
      );
    },
  );

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-border bg-card p-8">
        <div className="grid gap-6 md:grid-cols-2">
          <MinMaxInputs
            label="Views Range"
            min={minViews}
            max={maxViews}
            metricType="views"
            onChange={handleViewsChange}
          />

          <MinMaxInputs
            label="Followers Range"
            min={followersCount}
            max={maxFollowers}
            metricType="followers"
            onChange={handleFollowersChange}
          />

          <MinMaxInputs
            label="Likes Range"
            min={likesMin}
            max={likesMax}
            metricType="likes"
            onChange={handleLikesChange}
          />

          <MinMaxInputs
            label="Comments Range"
            min={commentsMin}
            max={commentsMax}
            metricType="comments"
            onChange={handleCommentsChange}
          />

          <MinMaxInputs
            label="Shares Range"
            min={sharesMin}
            max={sharesMax}
            metricType="shares"
            onChange={handleSharesChange}
          />

          <div className="space-y-2">
            <label className="text-sm font-medium text-primary">
              Sort Options
            </label>
            <div className="grid grid-cols-2 gap-4 h-full">
              <div className="flex flex-col space-y-2">
                <label className="text-xs text-muted-foreground">Sort By</label>
                <Select
                  value={sortBy ?? "none"}
                  onValueChange={(value) => {
                    setSortBy(
                      value === "none"
                        ? null
                        : (value as
                            | "user_followers"
                            | "views"
                            | "shares"
                            | "likes"),
                    );
                    handleResetPagination();
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select field" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    <SelectItem value="user_followers">Followers</SelectItem>
                    <SelectItem value="views">Views</SelectItem>
                    <SelectItem value="shares">Shares</SelectItem>
                    <SelectItem value="likes">Likes</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col space-y-2">
                <label className="text-xs text-muted-foreground">Order</label>
                <Select
                  value={sortOrder}
                  onValueChange={(value) => {
                    setSortOrder(value as "asc" | "desc");
                    handleResetPagination();
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="desc">Descending</SelectItem>
                    <SelectItem value="asc">Ascending</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-primary">
              Text Search
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search for keywords in caption or transcript..."
                value={textSearch}
                onChange={(e) => {
                  setTextSearch(e.target.value);
                  handleResetPagination();
                }}
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-primary">Hashtags</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Enter hashtags (comma-separated)"
                value={hashtags}
                onChange={(e) => {
                  setHashtags(e.target.value);
                  handleResetPagination();
                }}
                className="pl-9"
              />
            </div>
          </div>
        </div>

        <div className="mt-8 flex justify-end space-x-4">
          <Button variant="outline" onClick={handleClearFilters}>
            Clear All
          </Button>
          <Button
            variant="default"
            onClick={() => handleSearch()}
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Searching...
              </>
            ) : (
              "Search Videos"
            )}
          </Button>
        </div>
      </div>

      {/* Results Section */}
      {results ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">
              Found {results.pagination.total} videos
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {results.data.map((video: Video, index: number) => {
              const videoCard = (
                <div
                  key={video.id}
                  className="rounded-xl border border-border bg-card animate-in fade-in-0 slide-in-from-bottom-4"
                  style={{
                    animationDelay: `${index * 100}ms`,
                    animationDuration: "500ms",
                    animationFillMode: "both",
                  }}
                >
                  <div className="p-6">
                    <div className="flex items-start gap-4">
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate">
                          @{video.userHandle}
                        </h3>
                        <div className="mt-2 flex flex-wrap items-center gap-3">
                          <Badge
                            variant="secondary"
                            className="text-sm font-medium"
                          >
                            <span className="text-muted-foreground mr-1">
                              👥
                            </span>
                            {formatNumber(video.userFollowers)} followers
                          </Badge>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2">
                      <div className="rounded-lg bg-black overflow-hidden">
                        <div className="aspect-[9/16] w-full max-w-[325px] mx-auto relative">
                          {getVideoId(video.url, video.platform) && (
                            <>
                              {video.platform === "tiktok" && (
                                <iframe
                                  src={`https://www.tiktok.com/embed/v2/${getVideoId(video.url, video.platform)}`}
                                  style={{
                                    width: "100%",
                                    height: "100%",
                                    position: "absolute",
                                    left: "0px",
                                    top: "0px",
                                    border: "none",
                                    overflow: "hidden",
                                  }}
                                  scrolling="no"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                ></iframe>
                              )}
                              {video.platform === "instagram" && (
                                <iframe
                                  src={`https://www.instagram.com/p/${getVideoId(video.url, video.platform)}/embed/`}
                                  style={{
                                    width: "100%",
                                    height: "100%",
                                    position: "absolute",
                                    left: "0px",
                                    top: "0px",
                                    border: "none",
                                    overflow: "hidden",
                                  }}
                                  scrolling="no"
                                  allowFullScreen
                                ></iframe>
                              )}
                              {video.platform === "youtube" && (
                                <iframe
                                  src={`https://www.youtube.com/embed/${getVideoId(video.url, video.platform)}`}
                                  style={{
                                    width: "100%",
                                    height: "100%",
                                    position: "absolute",
                                    left: "0px",
                                    top: "0px",
                                    border: "none",
                                    overflow: "hidden",
                                  }}
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                ></iframe>
                              )}
                            </>
                          )}
                        </div>
                        <div className="p-4 bg-card">
                          <p className="text-sm line-clamp-2 mb-3">
                            {video.description}
                          </p>
                          <TooltipProvider>
                            <div className="flex flex-wrap items-center gap-3">
                              <Tooltip>
                                <TooltipTrigger>
                                  <div>
                                    <Badge
                                      variant="default"
                                      className="text-base font-semibold cursor-help"
                                    >
                                      <span className="mr-1">👁️</span>
                                      {formatNumber(video.views)}
                                    </Badge>
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent side="top">
                                  <p>
                                    Total number of views this video has
                                    received
                                  </p>
                                </TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger>
                                  <div>
                                    <Badge
                                      variant="destructive"
                                      className="text-base font-semibold cursor-help"
                                    >
                                      <span className="mr-1">❤️</span>
                                      {formatNumber(video.likes)}
                                    </Badge>
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent side="top">
                                  <p>
                                    Number of likes/hearts this video received
                                  </p>
                                </TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger>
                                  <div>
                                    <Badge
                                      variant="secondary"
                                      className="text-base font-semibold bg-green-600 hover:bg-green-700 text-white cursor-help"
                                    >
                                      <span className="mr-1">💬</span>
                                      {formatNumber(video.comments)}
                                    </Badge>
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent side="top">
                                  <p>Total number of comments on this video</p>
                                </TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger>
                                  <div>
                                    <Badge
                                      variant="secondary"
                                      className="text-base font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-help"
                                    >
                                      <span className="mr-1">🔄</span>
                                      {formatNumber(video.shares)}
                                    </Badge>
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent side="top">
                                  <p>
                                    Number of times this video was
                                    shared/reposted
                                  </p>
                                </TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger>
                                  <div>
                                    <Badge
                                      variant="secondary"
                                      className="text-base font-semibold bg-purple-600 hover:bg-purple-700 text-white cursor-help"
                                    >
                                      <span className="mr-1">📊</span>
                                      {formatRatio(
                                        video.views,
                                        video.userFollowers,
                                      )}
                                    </Badge>
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent side="top">
                                  <p>
                                    View-to-follower ratio: How many times more
                                    views than followers
                                    <br />
                                    Higher ratios indicate viral or highly
                                    engaging content
                                  </p>
                                </TooltipContent>
                              </Tooltip>
                            </div>
                          </TooltipProvider>
                          <div className="mt-2 text-xs text-muted-foreground">
                            Posted{" "}
                            {new Date(video.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => window.open(video.url, "_blank")}
                      >
                        <PlatformIcon platform={video.platform} />
                        <span className="ml-2">View Video</span>
                      </Button>
                    </div>
                  </div>
                </div>
              );
              return videoCard;
            })}
          </div>

          {results.pagination.totalPages > 1 && (
            <div className="flex justify-center items-center mt-8 gap-4">
              <Button
                variant="outline"
                onClick={handlePreviousPage}
                disabled={currentPage === 1 || isLoading}
              >
                Previous
              </Button>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Page</span>
                <Input
                  type="text"
                  value={pageInput}
                  onChange={(e) => handlePageInputChange(e.target.value)}
                  onKeyPress={handlePageInputKeyPress}
                  className="w-16 h-8 text-center"
                  min={1}
                  max={results.pagination.totalPages}
                />
                <span className="text-sm text-muted-foreground">
                  of {results.pagination.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleJumpToPage}
                  disabled={
                    isLoading ||
                    !pageInput ||
                    parseInt(pageInput) < 1 ||
                    parseInt(pageInput) > results.pagination.totalPages ||
                    parseInt(pageInput) === currentPage
                  }
                >
                  Go
                </Button>
              </div>
              <Button
                variant="outline"
                onClick={handleNextPage}
                disabled={
                  currentPage >= results.pagination.totalPages || isLoading
                }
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
                We're analyzing videos to find the best matches for your
                criteria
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
  );
}
