import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ExternalLink, Loader2, Mail, Search, User } from "lucide-react";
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
import { memo, useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PlatformIcon from "@/components/Generic/PlatformIcon";
import { api } from "@cvx/_generated/api";
import { useAction } from "convex/react";
import { useToast } from "@/components/ui/use-toast";

interface Creator {
  id: string;
  username: string;
  followers: number;
  averageViews: number;
  engagementRate: number;
  postsCount: number;
  age: string;
  gender: string;
  bio: string;
  mainCategory: string;
  subCategory: string;
  country: string;
  platform: "tiktok" | "instagram" | "youtube";
  email?: string;
  promotedProducts?: string[];
  nichesToPromote?: string[];
  profilePicUrl?: string;
  profileUrl: string;
}

interface PaginationResponse {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

interface TopYappersCreatorsResponse {
  data: Creator[];
  pagination: PaginationResponse;
}

// Categories based on TopYappers documentation
const MAIN_CATEGORIES = [
  "animals",
  "beauty",
  "business",
  "comedy",
  "cooking",
  "dance",
  "education",
  "entertainment",
  "fashion",
  "fitness",
  "food",
  "gaming",
  "health",
  "lifestyle",
  "music",
  "news",
  "pets",
  "sports",
  "tech",
  "travel",
  "other",
];

const GENDERS = ["male", "female", "other"];

const AGE_GROUPS = [
  "13-17",
  "18-24",
  "25-34",
  "35-44",
  "45-54",
  "55-64",
  "65+",
];

const COUNTRIES = [
  "United States",
  "Canada",
  "United Kingdom",
  "Australia",
  "Germany",
  "France",
  "Italy",
  "Spain",
  "Netherlands",
  "Sweden",
  "Norway",
  "Denmark",
  "Belgium",
  "Switzerland",
  "Austria",
  "Finland",
  "Portugal",
  "Ireland",
  "Czech Republic",
  "Poland",
  "Brazil",
  "Mexico",
  "Argentina",
  "Colombia",
  "Chile",
  "Peru",
  "Japan",
  "South Korea",
  "Singapore",
  "Hong Kong",
  "Taiwan",
  "Thailand",
  "Malaysia",
  "Philippines",
  "Indonesia",
  "India",
  "China",
  "Russia",
  "South Africa",
  "Nigeria",
  "Kenya",
  "Egypt",
  "Israel",
  "Turkey",
  "UAE",
  "Saudi Arabia",
  "Qatar",
  "Kuwait",
  "New Zealand",
];

const getDefaultValues = (type: string): { label: string; value: number }[] => {
  switch (type) {
    case "followers":
      return [
        { label: "1K", value: 1000 },
        { label: "10K", value: 10000 },
        { label: "100K", value: 100000 },
        { label: "1M", value: 1000000 },
        { label: "10M", value: 10000000 },
      ];
    case "averageViews":
      return [
        { label: "1K", value: 1000 },
        { label: "10K", value: 10000 },
        { label: "100K", value: 100000 },
        { label: "1M", value: 1000000 },
        { label: "10M", value: 10000000 },
      ];
    case "engagementRate":
      return [
        { label: "1%", value: 1 },
        { label: "2.5%", value: 2.5 },
        { label: "5%", value: 5 },
        { label: "10%", value: 10 },
        { label: "15%", value: 15 },
      ];
    default:
      return [];
  }
};

export default function TrendingCreators() {
  // Filter states
  const [followersMin, setFollowersMin] = useState<number | null>(null);
  const [followersMax, setFollowersMax] = useState<number | null>(null);
  const [averageViewsMin, setAverageViewsMin] = useState<number | null>(null);
  const [averageViewsMax, setAverageViewsMax] = useState<number | null>(null);
  const [engagementRateMin, setEngagementRateMin] = useState<number | null>(
    null,
  );
  const [engagementRateMax, setEngagementRateMax] = useState<number | null>(
    null,
  );
  const [age, setAge] = useState<string>("all");
  const [gender, setGender] = useState<string>("all");
  const [mainCategory, setMainCategory] = useState<string>("all");
  const [subCategory, setSubCategory] = useState<string>("");
  const [bio, setBio] = useState<string>("");
  const [promotedProducts, setPromotedProducts] = useState<string>("");
  const [nichesToPromote, setNichesToPromote] = useState<string>("");
  const [country, setCountry] = useState<string>("all");
  const [source, setSource] = useState<
    "tiktok" | "instagram" | "youtube" | "all"
  >("all");
  const [username, setUsername] = useState<string>("");
  const [emailExists, setEmailExists] = useState<boolean | null>(null);

  const { toast } = useToast();
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<TopYappersCreatorsResponse | null>(
    null,
  );

  const executeSearch = useAction(api.topyappers.getCreators);

  const handleSearch = async (page: number = 1) => {
    setIsLoading(true);
    try {
      const response = await executeSearch({
        page,
        followersMin: followersMin ?? undefined,
        followersMax: followersMax ?? undefined,
        averageViewsMin: averageViewsMin ?? undefined,
        averageViewsMax: averageViewsMax ?? undefined,
        engagementRateMin: engagementRateMin ?? undefined,
        engagementRateMax: engagementRateMax ?? undefined,
        age: age === "all" ? undefined : age,
        gender: gender === "all" ? undefined : gender,
        mainCategory: mainCategory === "all" ? undefined : mainCategory,
        subCategory: subCategory || undefined,
        bio: bio || undefined,
        promotedProducts: promotedProducts || undefined,
        nichesToPromote: nichesToPromote || undefined,
        country: country === "all" ? undefined : country,
        source: source === "all" ? undefined : source,
        username: username || undefined,
        emailExists: emailExists ?? undefined,
        perPage: 20,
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
      setResults(null);
    } finally {
      setIsLoading(false);
    }
  };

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
    const pageNumber = parseInt(pageInput);
    if (
      pageNumber >= 1 &&
      results &&
      pageNumber <= results.pagination.totalPages &&
      pageNumber !== currentPage
    ) {
      handleSearch(pageNumber);
    }
  };

  const handlePageInputChange = (value: string) => {
    setPageInput(value);
  };

  const handlePageInputKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleJumpToPage();
    }
  };

  const formatNumber = (num: number) => {
    if (num >= 1000000) {
      return `${(num / 1000000).toFixed(1)}M`;
    } else if (num >= 1000) {
      return `${(num / 1000).toFixed(1)}K`;
    }
    return num.toString();
  };

  const formatEngagementRate = (rate: number) => {
    return `${rate.toFixed(1)}%`;
  };

  const handleClearFilters = () => {
    setFollowersMin(null);
    setFollowersMax(null);
    setAverageViewsMin(null);
    setAverageViewsMax(null);
    setEngagementRateMin(null);
    setEngagementRateMax(null);
    setAge("all");
    setGender("all");
    setMainCategory("all");
    setSubCategory("");
    setBio("");
    setPromotedProducts("");
    setNichesToPromote("");
    setCountry("all");
    setSource("all");
    setUsername("");
    setEmailExists(null);
    setResults(null);
    setCurrentPage(1);
    setPageInput("1");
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
      metricType: "followers" | "averageViews" | "engagementRate";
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

  const CreatorCard = memo(({ creator }: { creator: Creator }) => (
    <Card className="p-4 hover:shadow-lg transition-shadow h-fit">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {creator.profilePicUrl ? (
              <img
                src={creator.profilePicUrl}
                alt={creator.username}
                className="w-12 h-12 rounded-full object-cover flex-shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                <User className="w-6 h-6 text-muted-foreground" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-semibold text-lg truncate">
                  @{creator.username}
                </h3>
                <PlatformIcon platform={creator.platform} />
              </div>
              <p className="text-sm text-muted-foreground truncate">
                {creator.country}
              </p>
            </div>
          </div>
          <div className="flex gap-2 flex-shrink-0">
            {creator.email && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="sm">
                      <Mail className="w-4 h-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Email available</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open(creator.profileUrl, "_blank")}
            >
              <ExternalLink className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">Followers:</span>
            <p className="font-medium break-words">
              {formatNumber(creator.followers)}
            </p>
          </div>
          <div>
            <span className="text-muted-foreground">Avg Views:</span>
            <p className="font-medium break-words">
              {formatNumber(creator.averageViews)}
            </p>
          </div>
          <div>
            <span className="text-muted-foreground">Engagement:</span>
            <p className="font-medium break-words">
              {formatEngagementRate(creator.engagementRate)}
            </p>
          </div>
          <div>
            <span className="text-muted-foreground">Posts:</span>
            <p className="font-medium break-words">{creator.postsCount}</p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary" className="text-xs break-words">
              {creator.mainCategory}
            </Badge>
            {creator.subCategory && (
              <Badge variant="outline" className="text-xs break-words">
                {creator.subCategory}
              </Badge>
            )}
            {creator.age && (
              <Badge variant="outline" className="text-xs break-words">
                {creator.age}
              </Badge>
            )}
            {creator.gender && (
              <Badge variant="outline" className="text-xs break-words">
                {creator.gender}
              </Badge>
            )}
          </div>
        </div>

        {creator.bio && (
          <div>
            <span className="text-sm text-muted-foreground">Bio:</span>
            <p className="text-sm mt-1 line-clamp-3 break-words">
              {creator.bio}
            </p>
          </div>
        )}

        {creator.promotedProducts && creator.promotedProducts.length > 0 && (
          <div>
            <span className="text-sm text-muted-foreground">
              Promoted Products:
            </span>
            <div className="flex flex-wrap gap-1 mt-1">
              {creator.promotedProducts.slice(0, 3).map((product, index) => (
                <Badge
                  key={index}
                  variant="outline"
                  className="text-xs break-words"
                >
                  {product}
                </Badge>
              ))}
              {creator.promotedProducts.length > 3 && (
                <Badge variant="outline" className="text-xs">
                  +{creator.promotedProducts.length - 3} more
                </Badge>
              )}
            </div>
          </div>
        )}

        {creator.nichesToPromote && creator.nichesToPromote.length > 0 && (
          <div>
            <span className="text-sm text-muted-foreground">
              Best Promotion Niches:
            </span>
            <div className="flex flex-wrap gap-1 mt-1">
              {creator.nichesToPromote.slice(0, 3).map((niche, index) => (
                <Badge
                  key={index}
                  variant="secondary"
                  className="text-xs break-words"
                >
                  {niche}
                </Badge>
              ))}
              {creator.nichesToPromote.length > 3 && (
                <Badge variant="secondary" className="text-xs">
                  +{creator.nichesToPromote.length - 3} more
                </Badge>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  ));

  return (
    <div className="space-y-6">
      {/* Search Filters */}
      <Card className="p-6">
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Search Filters</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Username Search */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Username</label>
              <Input
                placeholder="Search by username..."
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>

            {/* Platform */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Platform</label>
              <Select
                value={source}
                onValueChange={(value) =>
                  setSource(value as "tiktok" | "instagram" | "youtube" | "all")
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select platform" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Platforms</SelectItem>
                  <SelectItem value="tiktok">TikTok</SelectItem>
                  <SelectItem value="instagram">Instagram</SelectItem>
                  <SelectItem value="youtube">YouTube</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Main Category */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Category</label>
              <Select value={mainCategory} onValueChange={setMainCategory}>
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {MAIN_CATEGORIES.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category.charAt(0).toUpperCase() + category.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Gender */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Gender</label>
              <Select value={gender} onValueChange={setGender}>
                <SelectTrigger>
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Genders</SelectItem>
                  {GENDERS.map((g) => (
                    <SelectItem key={g} value={g}>
                      {g.charAt(0).toUpperCase() + g.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Age Group */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Age Group</label>
              <Select value={age} onValueChange={setAge}>
                <SelectTrigger>
                  <SelectValue placeholder="Select age group" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Ages</SelectItem>
                  {AGE_GROUPS.map((ageGroup) => (
                    <SelectItem key={ageGroup} value={ageGroup}>
                      {ageGroup}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Email Exists */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Email Available</label>
              <Select
                value={emailExists === null ? "none" : emailExists.toString()}
                onValueChange={(value) =>
                  setEmailExists(value === "none" ? null : value === "true")
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Email preference" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No preference</SelectItem>
                  <SelectItem value="true">Email available</SelectItem>
                  <SelectItem value="false">No email required</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Min/Max Filters */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <MinMaxInputs
              label="Followers Range"
              min={followersMin}
              max={followersMax}
              metricType="followers"
              onChange={(min, max) => {
                setFollowersMin(min);
                setFollowersMax(max);
              }}
            />
            <MinMaxInputs
              label="Average Views Range"
              min={averageViewsMin}
              max={averageViewsMax}
              metricType="averageViews"
              onChange={(min, max) => {
                setAverageViewsMin(min);
                setAverageViewsMax(max);
              }}
            />
            <MinMaxInputs
              label="Engagement Rate Range"
              min={engagementRateMin}
              max={engagementRateMax}
              metricType="engagementRate"
              onChange={(min, max) => {
                setEngagementRateMin(min);
                setEngagementRateMax(max);
              }}
            />
          </div>

          {/* Additional Text Filters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Bio Keywords</label>
              <Input
                placeholder="Keywords in bio..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Country</label>
              <Select value={country} onValueChange={setCountry}>
                <SelectTrigger>
                  <SelectValue placeholder="Select country" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Countries</SelectItem>
                  {COUNTRIES.map((countryName) => (
                    <SelectItem key={countryName} value={countryName}>
                      {countryName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Promoted Products</label>
              <Input
                placeholder="Products they've promoted..."
                value={promotedProducts}
                onChange={(e) => setPromotedProducts(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Niches to Promote</label>
              <Input
                placeholder="Suitable niches..."
                value={nichesToPromote}
                onChange={(e) => setNichesToPromote(e.target.value)}
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2 pt-4">
            <Button onClick={() => handleSearch(1)} disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Searching...
                </>
              ) : (
                <>
                  <Search className="w-4 h-4 mr-2" />
                  Search Creators
                </>
              )}
            </Button>
            <Button variant="outline" onClick={handleClearFilters}>
              Clear Filters
            </Button>
          </div>
        </div>
      </Card>

      {/* Results */}
      {results && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">
              Found {results.pagination.total} creators
            </h3>

            {/* Pagination */}
            {results.pagination.totalPages > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePreviousPage}
                  disabled={currentPage === 1}
                >
                  Previous
                </Button>

                <div className="flex items-center gap-1">
                  <Input
                    value={pageInput}
                    onChange={(e) => handlePageInputChange(e.target.value)}
                    onKeyPress={handlePageInputKeyPress}
                    className="w-16 text-center text-sm"
                  />
                  <span className="text-sm text-muted-foreground">
                    of {results.pagination.totalPages}
                  </span>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleNextPage}
                  disabled={currentPage === results.pagination.totalPages}
                >
                  Next
                </Button>
              </div>
            )}
          </div>

          {/* Creator Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {results.data.map((creator) => (
              <CreatorCard key={creator.id} creator={creator} />
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {results && results.data.length === 0 && (
        <Card className="p-8 text-center">
          <h3 className="text-lg font-semibold mb-2">No creators found</h3>
          <p className="text-muted-foreground">
            Try adjusting your search filters to find more creators.
          </p>
        </Card>
      )}
    </div>
  );
}
