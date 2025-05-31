import { ArrowUpRight, Loader2, Mail, Search, Send, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import {
  formatDate,
  getStatusColor,
  getStatusDisplayText,
} from "@/utils/format";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { ConvexError } from "convex/values";
import { Route as CreatorProfilePage } from "@/routes/_app/_auth/creators/$creatorId";
import EditAppInfo from "./EditAppInfo";
import { Id } from "@cvx/_generated/dataModel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PlatformIcon from "@/components/Generic/PlatformIcon";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { formatNumber } from "@/utils/format";
import { useAccount } from "@/state/useAccount";
import { useNavigate } from "@tanstack/react-router";
import { usePaginatedQuery } from "convex/react";
import { useToast } from "@/components/ui/use-toast";

interface Creator {
  _id: Id<"creators">;
  name?: string;
  bio?: string;
  profileImage?: string;
  hasActivePartnership: boolean;
  hasPendingApplication: boolean;
  socials: {
    tiktok?: Array<{ handle: string; followers: number; posts: number }>;
    instagram?: Array<{ handle: string; followers: number; posts: number }>;
    youtube?: Array<{ handle: string; followers: number; posts: number }>;
  };
}

const SearchInput = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) => (
  <div className="relative">
    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
    <Input
      placeholder="Search creators..."
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="pl-9"
    />
  </div>
);

const CreatorCard = ({
  creator,
  onClick,
}: {
  creator: Creator;
  onClick: () => void;
}) => (
  <div
    className="rounded-lg border border-border bg-card p-6 cursor-pointer hover:bg-secondary/50 transition-colors"
    onClick={onClick}
  >
    <div className="flex items-start gap-6 transition-colors">
      <img
        src={creator.profileImage}
        alt={creator.name}
        className="h-16 w-16 rounded-full shrink-0 border-2 border-border"
      />
      <div className="flex-1 min-w-0">
        <h3 className="text-lg font-semibold text-primary truncate mb-2">
          {creator.name}
        </h3>
        {creator.bio && (
          <p className="text-sm text-primary/60 line-clamp-2 mb-4">
            {creator.bio}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          {creator.socials.youtube?.map((youtube) => (
            <div
              key={youtube.handle}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-primary/60 hover:text-primary transition-colors text-sm"
            >
              <PlatformIcon platform="youtube" />
              <span>@{youtube.handle}</span>
              <span className="text-xs text-primary/60">
                {formatNumber(youtube.followers)}
              </span>
            </div>
          ))}
          {creator.socials.instagram?.map((instagram) => (
            <div
              key={instagram.handle}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-primary/60 hover:text-primary transition-colors text-sm"
            >
              <PlatformIcon platform="instagram" />
              <span>@{instagram.handle}</span>
              <span className="text-xs text-primary/60">
                {formatNumber(instagram.followers)}
              </span>
            </div>
          ))}
          {creator.socials.tiktok?.map((tiktok) => (
            <div
              key={tiktok.handle}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-primary/60 hover:text-primary transition-colors text-sm"
            >
              <PlatformIcon platform="tiktok" />
              <span>@{tiktok.handle}</span>
              <span className="text-xs text-primary/60">
                {formatNumber(tiktok.followers)}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col items-end gap-2">
        {creator.hasActivePartnership && (
          <span className="px-3 py-1 text-xs font-medium rounded-full bg-green-500/10 text-green-500">
            Active Partnership
          </span>
        )}
        {creator.hasPendingApplication && (
          <span className="px-3 py-1 text-xs font-medium rounded-full bg-yellow-500/10 text-yellow-500">
            Pending Application
          </span>
        )}
        {!creator.hasActivePartnership && !creator.hasPendingApplication && (
          <ArrowUpRight className="h-5 w-5 text-primary/60" />
        )}
      </div>
    </div>
  </div>
);

const CreatorsList = ({
  appId,
  onCreatorClick,
}: {
  appId: Id<"apps">;
  onCreatorClick: (creatorId: Id<"creators">) => void;
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const {
    results: creators,
    status: creatorsStatus,
    loadMore: loadMoreCreators,
  } = usePaginatedQuery(
    api.creators.getPaginatedCreators,
    {
      appId,
      searchQuery: debouncedSearchQuery,
    },
    { initialNumItems: debouncedSearchQuery ? 100 : 30 },
  );

  return (
    <div className="flex flex-col gap-6">
      <SearchInput value={searchQuery} onChange={setSearchQuery} />
      <div className="grid grid-cols-1 gap-4">
        {creatorsStatus === "LoadingMore" ? (
          <div className="flex justify-center p-8">
            <Loader2 className="animate-spin" />
          </div>
        ) : creators && creators.length > 0 ? (
          creators.map((creator: Creator) => (
            <CreatorCard
              key={creator._id}
              creator={creator}
              onClick={() => onCreatorClick(creator._id)}
            />
          ))
        ) : (
          <div className="text-center text-primary/60 p-8">
            No creators found
          </div>
        )}
      </div>
      {creators && creators.length > 0 && creatorsStatus === "CanLoadMore" && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => loadMoreCreators(10)}>
            Load More
          </Button>
        </div>
      )}
    </div>
  );
};

const InviteCreatorDialog = ({
  open,
  onOpenChange,
  appId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appId: Id<"apps">;
}) => {
  const [email, setEmail] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [currency, setCurrency] = useState<"usd" | "eur" | "gbp">("usd");
  const [requiredVideoCount, setRequiredVideoCount] = useState("");
  const [flatFeePerVideo, setFlatFeePerVideo] = useState("");
  const [cpm, setCpm] = useState("");
  const [minimumViewsRequiredPerVideo, setMinimumViewsRequiredPerVideo] =
    useState("");
  const [maximumPaymentCapPerVideo, setMaximumPaymentCapPerVideo] =
    useState("");
  const [customMessage, setCustomMessage] = useState("");
  const { toast } = useToast();

  const { mutateAsync: inviteCreator, isPending } = useMutation({
    mutationFn: useConvexMutation(api.invites.inviteCreator),
  });

  const resetForm = () => {
    setEmail("");
    setStartDate("");
    setEndDate("");
    setCurrency("usd");
    setRequiredVideoCount("");
    setFlatFeePerVideo("");
    setCpm("");
    setMinimumViewsRequiredPerVideo("");
    setMaximumPaymentCapPerVideo("");
    setCustomMessage("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email || !startDate || !endDate || !requiredVideoCount) {
      toast({
        title: "Error",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      return;
    }

    // Validate that end date is not before start date
    if (new Date(endDate) <= new Date(startDate)) {
      toast({
        title: "Error",
        description: "End date must be after the start date.",
        variant: "destructive",
      });
      return;
    }

    try {
      await inviteCreator({
        appId,
        email,
        startDate: new Date(startDate).getTime(),
        endDate: new Date(endDate).getTime(),
        currency,
        requiredVideoCount: parseInt(requiredVideoCount),
        flatFeePerVideo: flatFeePerVideo
          ? parseFloat(flatFeePerVideo)
          : undefined,
        cpm: cpm ? parseFloat(cpm) : undefined,
        minimumViewsRequiredPerVideo: minimumViewsRequiredPerVideo
          ? parseInt(minimumViewsRequiredPerVideo)
          : undefined,
        maximumPaymentCapPerVideo: maximumPaymentCapPerVideo
          ? parseFloat(maximumPaymentCapPerVideo)
          : undefined,
        customMessage: customMessage || undefined,
      });

      toast({
        title: "Invite sent!",
        description:
          "The creator invitation has been sent successfully. You can review your creator invitations in the settings page.",
      });

      resetForm();
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof ConvexError
            ? error.data
            : "Failed to send invitation. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Invite Creator</DialogTitle>
          <DialogDescription>
            Send a partnership invitation to a creator with pre-defined contract
            terms.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic Information */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="email">Creator Email *</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="creator@example.com"
                required
              />
            </div>

            <div>
              <Label htmlFor="message">Custom Message</Label>
              <Textarea
                id="message"
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Add a personal message to the creator..."
                rows={3}
              />
            </div>
          </div>

          {/* Contract Terms */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium">Contract Terms</h3>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="startDate">Start Date *</Label>
                <Input
                  id="startDate"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="endDate">End Date *</Label>
                <Input
                  id="endDate"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  min={startDate || undefined}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="currency">Currency</Label>
                <Select
                  value={currency}
                  onValueChange={(value: "usd" | "eur" | "gbp") =>
                    setCurrency(value)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="usd">USD ($)</SelectItem>
                    <SelectItem value="eur">EUR (€)</SelectItem>
                    <SelectItem value="gbp">GBP (£)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="videoCount">
                  Required Video Count (Monthly) *
                </Label>
                <Input
                  id="videoCount"
                  type="number"
                  min="1"
                  value={requiredVideoCount}
                  onChange={(e) => setRequiredVideoCount(e.target.value)}
                  placeholder="e.g., 10"
                  required
                />
              </div>
            </div>

            {/* Payment Terms */}
            <div className="space-y-4">
              <h4 className="font-medium">Payment Terms</h4>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="flatFee">Flat Fee per Video</Label>
                  <Input
                    id="flatFee"
                    type="number"
                    min="0"
                    step="0.01"
                    value={flatFeePerVideo}
                    onChange={(e) => setFlatFeePerVideo(e.target.value)}
                    placeholder="e.g., 100.00"
                  />
                </div>
                <div>
                  <Label htmlFor="cpm"> CPM (Cost Per Thousand Views)</Label>
                  <Input
                    id="cpm"
                    type="number"
                    min="0"
                    step="0.01"
                    value={cpm}
                    onChange={(e) => setCpm(e.target.value)}
                    placeholder="e.g., 5.00"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="minViews">Minimum Views Required</Label>
                  <Input
                    id="minViews"
                    type="number"
                    min="0"
                    value={minimumViewsRequiredPerVideo}
                    onChange={(e) =>
                      setMinimumViewsRequiredPerVideo(e.target.value)
                    }
                    placeholder="e.g., 10000"
                  />
                </div>
                <div>
                  <Label htmlFor="maxPayment">Maximum Payment Cap</Label>
                  <Input
                    id="maxPayment"
                    type="number"
                    min="0"
                    step="0.01"
                    value={maximumPaymentCapPerVideo}
                    onChange={(e) =>
                      setMaximumPaymentCapPerVideo(e.target.value)
                    }
                    placeholder="e.g., 500.00"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Sending..." : "Send Invitation"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default function AppsPartnerships() {
  const { appId } = useAccount();
  const [editingApp, setEditingApp] = useState(false);
  const [showFindCreatorsDialog, setShowFindCreatorsDialog] = useState(false);
  const [showInviteCreatorDialog, setShowInviteCreatorDialog] = useState(false);
  const { toast } = useToast();

  const { data: app, isLoading: isLoadingApp } = useQuery(
    convexQuery(api.apps.getApp, {
      appId: appId,
    }),
  );

  const {
    results: contracts,
    status: contractsStatus,
    loadMore: loadMoreContracts,
  } = usePaginatedQuery(
    api.partnerships.getPaginatedCreatorPartnershipsAndApplicationsForApp,
    { appId: appId, type: "contracts" },
    { initialNumItems: 10 },
  );

  const {
    results: applications,
    status: applicationsStatus,
    loadMore: loadMoreApplications,
  } = usePaginatedQuery(
    api.partnerships.getPaginatedCreatorPartnershipsAndApplicationsForApp,
    { appId: appId, type: "applications" },
    { initialNumItems: 10 },
  );

  const navigate = useNavigate();

  const handleApplicationClick = (creatorId: Id<"creators">) => {
    navigate({
      to: CreatorProfilePage.fullPath,
      params: { creatorId },
    });
  };

  const handleShareApplication = async () => {
    const url = `${window.location.origin}/applications?appId=${appId}`;
    await navigator.clipboard.writeText(url);
    toast({
      title: "Link copied",
      description:
        "Share this link with creators so they can apply for a partnership with you.",
    });
  };

  if (isLoadingApp) {
    return (
      <div className="absolute inset-0 flex h-full w-full items-center justify-center">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  if (app?.status !== "active" || editingApp) {
    return (
      <EditAppInfo
        editingApp={editingApp}
        setEditingApp={setEditingApp}
        app={app}
      />
    );
  }

  const hasContracts = contracts && contracts.length > 0;
  const hasApplications = applications && applications.length > 0;
  const showCreatorsList =
    app?.status === "active" && !hasContracts && !hasApplications;

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        <div className="flex items-center justify-between">
          {!showCreatorsList && (
            <div className="flex items-center gap-3">
              <Button
                variant="default"
                onClick={() => setShowFindCreatorsDialog(true)}
              >
                <Users className="w-4 h-4 mr-2" />
                Find Creators
              </Button>
              <Button
                variant="secondary"
                onClick={() => setShowInviteCreatorDialog(true)}
              >
                <Mail className="w-4 h-4 mr-2" />
                Invite Creator
              </Button>
              <Button variant="outline" onClick={handleShareApplication}>
                <Send className="w-4 h-4 mr-2" />
                Share Application Link
              </Button>
            </div>
          )}
          <div className="flex items-center gap-4 ml-auto">
            <Button
              variant="secondary"
              onClick={() => setEditingApp(!editingApp)}
            >
              Edit Brief & TestFlight
            </Button>
          </div>
        </div>

        {showCreatorsList ? (
          <CreatorsList
            appId={appId as Id<"apps">}
            onCreatorClick={handleApplicationClick}
          />
        ) : (
          <>
            <Dialog
              open={showFindCreatorsDialog}
              onOpenChange={setShowFindCreatorsDialog}
            >
              <DialogContent className="max-w-4xl min-h-[600px]">
                <DialogHeader>
                  <DialogTitle>Find Creators</DialogTitle>
                </DialogHeader>
                <CreatorsList
                  appId={appId as Id<"apps">}
                  onCreatorClick={handleApplicationClick}
                />
              </DialogContent>
            </Dialog>

            <InviteCreatorDialog
              open={showInviteCreatorDialog}
              onOpenChange={setShowInviteCreatorDialog}
              appId={appId as Id<"apps">}
            />

            {hasContracts && hasApplications ? (
              <Tabs defaultValue="contracts" className="w-full">
                <TabsList className="grid w-full grid-cols-2 mb-8">
                  <TabsTrigger value="contracts">Active Creators</TabsTrigger>
                  <TabsTrigger value="applications">
                    Applications
                    {applications?.filter((app) => app.status === "pending")
                      .length > 0 && (
                      <span className="ml-2 px-2 py-0.5 text-xs bg-primary/10 rounded-full">
                        {
                          applications.filter((app) => app.status === "pending")
                            .length
                        }
                      </span>
                    )}
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="contracts" className="mt-0">
                  <div className="rounded-lg border border-border bg-card">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="border-b border-border bg-secondary">
                          <tr>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Creator Name
                            </th>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Start Date
                            </th>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              End Date
                            </th>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Status
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {contractsStatus === "LoadingMore" ? (
                            <tr>
                              <td colSpan={4} className="px-6 py-4 text-center">
                                <Loader2 className="animate-spin" />
                              </td>
                            </tr>
                          ) : contracts && contracts.length > 0 ? (
                            contracts.map((partnership) => (
                              <tr
                                key={partnership.creatorId}
                                className="cursor-pointer hover:bg-secondary/50"
                                onClick={() => {
                                  handleApplicationClick(partnership.creatorId);
                                }}
                              >
                                <td className="px-6 py-4 text-sm text-primary hover:underline">
                                  {partnership.creator?.name}
                                </td>
                                <td className="px-6 py-4 text-sm text-primary">
                                  {formatDate(
                                    new Date(
                                      partnership._creationTime,
                                    ).toISOString(),
                                  )}
                                </td>
                                <td className="px-6 py-4 text-sm text-primary">
                                  -
                                </td>
                                <td className="px-6 py-4 text-sm">
                                  <span
                                    className={`font-medium ${getStatusColor(
                                      partnership.status,
                                    )}`}
                                  >
                                    {getStatusDisplayText(partnership.status)}
                                  </span>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td
                                colSpan={4}
                                className="px-6 py-4 text-center text-primary/60"
                              >
                                No partnerships found
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    {contracts &&
                      contracts.length > 0 &&
                      contractsStatus === "CanLoadMore" && (
                        <div className="flex justify-center p-4 border-t border-border">
                          <Button
                            variant="outline"
                            onClick={() => loadMoreContracts(10)}
                          >
                            Load More
                          </Button>
                        </div>
                      )}
                  </div>
                </TabsContent>

                <TabsContent value="applications" className="mt-0">
                  <div className="rounded-lg border border-border bg-card">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="border-b border-border bg-secondary">
                          <tr>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Creator Name
                            </th>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Apply Date
                            </th>

                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Status
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {applicationsStatus === "LoadingMore" ? (
                            <tr>
                              <td colSpan={4} className="px-6 py-4 text-center">
                                <Loader2 className="animate-spin" />
                              </td>
                            </tr>
                          ) : applications && applications.length > 0 ? (
                            applications.map((partnership) => (
                              <tr
                                key={partnership.creatorId}
                                className="cursor-pointer hover:bg-secondary/50"
                                onClick={() => {
                                  handleApplicationClick(partnership.creatorId);
                                }}
                              >
                                <td className="px-6 py-4 text-sm text-primary hover:underline">
                                  {partnership.creator?.name}
                                </td>
                                <td className="px-6 py-4 text-sm text-primary">
                                  {formatDate(
                                    new Date(
                                      partnership._creationTime,
                                    ).toISOString(),
                                  )}
                                </td>
                                <td className="px-6 py-4 text-sm">
                                  <span
                                    className={`font-medium ${getStatusColor(
                                      partnership.status,
                                    )}`}
                                  >
                                    {getStatusDisplayText(partnership.status)}
                                  </span>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td
                                colSpan={4}
                                className="px-6 py-4 text-center text-primary/60"
                              >
                                No applications found
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    {applications &&
                      applications.length > 0 &&
                      applicationsStatus === "CanLoadMore" && (
                        <div className="flex justify-center p-4 border-t border-border">
                          <Button
                            variant="outline"
                            onClick={() => loadMoreApplications(10)}
                          >
                            Load More
                          </Button>
                        </div>
                      )}
                  </div>
                </TabsContent>
              </Tabs>
            ) : (
              <div className="w-full">
                {hasContracts && (
                  <div className="rounded-lg border border-border bg-card">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="border-b border-border bg-secondary">
                          <tr>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Creator Name
                            </th>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Start Date
                            </th>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              End Date
                            </th>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Status
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {contractsStatus === "LoadingMore" ? (
                            <tr>
                              <td colSpan={4} className="px-6 py-4 text-center">
                                <Loader2 className="animate-spin" />
                              </td>
                            </tr>
                          ) : contracts && contracts.length > 0 ? (
                            contracts.map((partnership) => (
                              <tr
                                key={partnership.creatorId}
                                className="cursor-pointer hover:bg-secondary/50"
                                onClick={() => {
                                  handleApplicationClick(partnership.creatorId);
                                }}
                              >
                                <td className="px-6 py-4 text-sm text-primary hover:underline">
                                  {partnership.creator?.name}
                                </td>
                                <td className="px-6 py-4 text-sm text-primary">
                                  {formatDate(
                                    new Date(
                                      partnership._creationTime,
                                    ).toISOString(),
                                  )}
                                </td>
                                <td className="px-6 py-4 text-sm text-primary">
                                  -
                                </td>
                                <td className="px-6 py-4 text-sm">
                                  <span
                                    className={`font-medium ${getStatusColor(
                                      partnership.status,
                                    )}`}
                                  >
                                    {getStatusDisplayText(partnership.status)}
                                  </span>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td
                                colSpan={4}
                                className="px-6 py-4 text-center text-primary/60"
                              >
                                No partnerships found
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {hasApplications && (
                  <div className="rounded-lg border border-border bg-card">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="border-b border-border bg-secondary">
                          <tr>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Creator Name
                            </th>
                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Apply Date
                            </th>

                            <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                              Status
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {applicationsStatus === "LoadingMore" ? (
                            <tr>
                              <td colSpan={4} className="px-6 py-4 text-center">
                                <Loader2 className="animate-spin" />
                              </td>
                            </tr>
                          ) : applications && applications.length > 0 ? (
                            applications.map((partnership) => (
                              <tr
                                key={partnership.creatorId}
                                className="cursor-pointer hover:bg-secondary/50"
                                onClick={() => {
                                  handleApplicationClick(partnership.creatorId);
                                }}
                              >
                                <td className="px-6 py-4 text-sm text-primary hover:underline">
                                  {partnership.creator?.name}
                                </td>
                                <td className="px-6 py-4 text-sm text-primary">
                                  {formatDate(
                                    new Date(
                                      partnership._creationTime,
                                    ).toISOString(),
                                  )}
                                </td>
                                <td className="px-6 py-4 text-sm">
                                  <span
                                    className={`font-medium ${getStatusColor(
                                      partnership.status,
                                    )}`}
                                  >
                                    {getStatusDisplayText(partnership.status)}
                                  </span>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td
                                colSpan={4}
                                className="px-6 py-4 text-center text-primary/60"
                              >
                                No applications found
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
