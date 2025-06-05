import {
  ArrowUpRight,
  Filter,
  Loader2,
  Mail,
  Plus,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import {
  ContractTermsData,
  ContractTermsForm,
} from "../Partnership/ContractTermsForm";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { ConvexError } from "convex/values";
import { Route as CreatorProfilePage } from "@/routes/_app/_auth/creators/$creatorId";
import CreatorSocialCard from "../Creators/CreatorSocialCard";
import EditAppInfo from "./EditAppInfo";
import { Id } from "@cvx/_generated/dataModel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import StatusBadge from "../Generic/StatusBadge";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { formatDate } from "@/utils/format";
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

interface InviteCreatorData {
  appId: Id<"apps">;
  emails: string[];
  startDate: number;
  endDate: number;
  currency: "usd" | "eur" | "gbp";
  requiredVideos: {
    count: number;
    duration: number;
  };
  customMessage?: string;
  flatFee?: {
    perVideo?: number;
    timePeriod?: {
      amount: number;
      days: number;
    };
  };
  cpmRate?: {
    type: "totalViews" | "perVideo";
    threshold: number;
    rate: number;
    maxPayout?: number;
    cutoffPeriod: number;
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
            <CreatorSocialCard
              key={youtube.handle}
              url={`https://www.youtube.com/results?search_query=${youtube.handle}`}
              platform="youtube"
              handle={youtube.handle}
              followers={youtube.followers}
              posts={youtube.posts}
            />
          ))}
          {creator.socials.instagram?.map((instagram) => (
            <CreatorSocialCard
              key={instagram.handle}
              url={`https://www.instagram.com/${instagram.handle}`}
              platform="instagram"
              handle={instagram.handle}
              followers={instagram.followers}
              posts={instagram.posts}
            />
          ))}
          {creator.socials.tiktok?.map((tiktok) => (
            <CreatorSocialCard
              key={tiktok.handle}
              url={`https://www.tiktok.com/@${tiktok.handle}`}
              platform="tiktok"
              handle={tiktok.handle}
              followers={tiktok.followers}
              posts={tiktok.posts}
            />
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
  const [emails, setEmails] = useState<string[]>([""]);
  const [customMessage, setCustomMessage] = useState("");
  const [contractData, setContractData] = useState<ContractTermsData>({
    startDate: Date.now(),
    endDate: new Date(
      new Date().getFullYear(),
      new Date().getMonth() + 1,
      0,
    ).getTime(), // End of current month
    currency: "usd",
    requiredVideos: {
      count: 1,
      duration: 30,
    },
  });
  const { toast } = useToast();

  const { mutateAsync: inviteCreator, isPending } = useMutation({
    mutationFn: useConvexMutation(api.invites.inviteCreator),
  });

  const resetForm = () => {
    setEmails([""]);
    setCustomMessage("");
    setContractData({
      startDate: Date.now(),
      endDate: Date.now() + 90 * 24 * 60 * 60 * 1000,
      currency: "usd",
      requiredVideos: {
        count: 1,
        duration: 30,
      },
    });
  };

  const addEmailField = () => {
    setEmails([...emails, ""]);
  };

  const removeEmailField = (index: number) => {
    if (emails.length > 1) {
      setEmails(emails.filter((_, i) => i !== index));
    }
  };

  const updateEmail = (index: number, value: string) => {
    const updatedEmails = [...emails];
    updatedEmails[index] = value;
    setEmails(updatedEmails);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Filter out empty emails and validate
    const validEmails = emails.filter((email) => email.trim() !== "");

    if (
      validEmails.length === 0 ||
      !contractData.startDate ||
      !contractData.endDate ||
      !contractData.requiredVideos.count
    ) {
      toast({
        title: "Error",
        description:
          "Please fill in all required fields and at least one email.",
        variant: "destructive",
      });
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const invalidEmails = validEmails.filter(
      (email) => !emailRegex.test(email.trim()),
    );

    if (invalidEmails.length > 0) {
      toast({
        title: "Error",
        description: "Please enter valid email addresses for all fields.",
        variant: "destructive",
      });
      return;
    }

    // Validate that end date is not before start date
    if (new Date(contractData.endDate) <= new Date(contractData.startDate)) {
      toast({
        title: "Error",
        description: "End date must be after the start date.",
        variant: "destructive",
      });
      return;
    }

    // Build the invitation data
    const inviteData: InviteCreatorData = {
      appId,
      emails: validEmails.map((email) => email.trim()),
      ...contractData,
      customMessage: customMessage || undefined,
      cpmRate: contractData.cpmRate
        ? {
            ...contractData.cpmRate,
            cutoffPeriod: contractData.cpmRate.cutoffPeriod || 10,
          }
        : undefined,
    };

    try {
      await inviteCreator(inviteData);

      toast({
        title: "Invites sent!",
        description: `${validEmails.length} creator invitation${validEmails.length > 1 ? "s have" : " has"} been sent successfully. You can review your creator invitations in the settings page.`,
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
          <DialogTitle>
            Invite Creator{emails.filter((e) => e.trim()).length > 1 ? "s" : ""}
          </DialogTitle>
          <DialogDescription>
            Send partnership invitation
            {emails.filter((e) => e.trim()).length > 1 ? "s" : ""} to creator
            {emails.filter((e) => e.trim()).length > 1 ? "s" : ""} with
            pre-defined contract terms.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic Information */}
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label htmlFor="emails">
                  Creator Email{emails.length > 1 ? "s" : ""} *
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addEmailField}
                  className="text-xs"
                >
                  <Plus className="h-3 w-3 mr-1" />
                  Add Email
                </Button>
              </div>
              <div className="space-y-2">
                {emails.map((email, index) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      type="email"
                      value={email}
                      onChange={(e) => updateEmail(index, e.target.value)}
                      placeholder={`creator${index > 0 ? index + 1 : ""}@example.com`}
                      required={index === 0}
                      className="flex-1"
                    />
                    {emails.length > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => removeEmailField(index)}
                        className="px-2"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              {emails.filter((e) => e.trim()).length > 1 && (
                <p className="text-xs text-muted-foreground mt-1">
                  {emails.filter((e) => e.trim()).length} creator
                  {emails.filter((e) => e.trim()).length > 1 ? "s" : ""} will
                  receive the same invitation
                </p>
              )}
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
            <ContractTermsForm
              contractData={contractData}
              onContractDataChange={setContractData}
              showDateFields={true}
            />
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
              {isPending
                ? "Sending..."
                : `Send Invitation${emails.filter((e) => e.trim()).length > 1 ? "s" : ""}`}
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

  // Define the status types
  type ContractStatus =
    | "pendingApproval"
    | "active"
    | "completed"
    | "terminated";
  type ApplicationStatus = "pending" | "approved" | "rejected";

  // State for status filters - separate for contracts and applications
  const [selectedContractStatuses, setSelectedContractStatuses] = useState<
    string[]
  >(["active"]);
  const [selectedApplicationStatuses, setSelectedApplicationStatuses] =
    useState<string[]>(["pending"]);
  const [hasInitialized, setHasInitialized] = useState(false);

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

  // Get all unique statuses for both contracts and applications
  const allContractStatuses: ContractStatus[] = Array.from(
    new Set(
      contracts
        ?.map((contract) => contract.status)
        .filter((status): status is ContractStatus => status !== undefined) ||
        [],
    ),
  );

  const allApplicationStatuses: ApplicationStatus[] = Array.from(
    new Set(
      applications
        ?.map((application) => application.status)
        .filter(
          (status): status is ApplicationStatus => status !== undefined,
        ) || [],
    ),
  );

  // Initialize selectedStatuses when data loads (only once)
  useEffect(() => {
    if (
      (allContractStatuses.length > 0 || allApplicationStatuses.length > 0) &&
      !hasInitialized
    ) {
      // Smart defaults based on what statuses actually exist in the data

      // For contracts: prefer "active" if it exists, otherwise show all available statuses
      if (allContractStatuses.length > 0) {
        const hasActiveContracts = allContractStatuses.includes("active");
        setSelectedContractStatuses(
          hasActiveContracts ? ["active"] : [...allContractStatuses],
        );
      }

      // For applications: prefer "pending" if it exists, otherwise show all available statuses
      if (allApplicationStatuses.length > 0) {
        const hasPendingApplications =
          allApplicationStatuses.includes("pending");
        setSelectedApplicationStatuses(
          hasPendingApplications ? ["pending"] : [...allApplicationStatuses],
        );
      }

      setHasInitialized(true);
    }
  }, [
    allContractStatuses.length,
    allApplicationStatuses.length,
    hasInitialized,
    allContractStatuses,
    allApplicationStatuses,
  ]);

  // Filter contracts and applications based on selected statuses
  const filteredContracts =
    contracts?.filter(
      (contract) =>
        contract.status && selectedContractStatuses.includes(contract.status),
    ) || [];

  const filteredApplications =
    applications?.filter(
      (application) =>
        application.status &&
        selectedApplicationStatuses.includes(application.status),
    ) || [];

  const handleContractStatusToggle = (status: string, checked: boolean) => {
    if (checked) {
      setSelectedContractStatuses((prev) => [...prev, status]);
    } else {
      setSelectedContractStatuses((prev) => prev.filter((s) => s !== status));
    }
  };

  const handleApplicationStatusToggle = (status: string, checked: boolean) => {
    if (checked) {
      setSelectedApplicationStatuses((prev) => [...prev, status]);
    } else {
      setSelectedApplicationStatuses((prev) =>
        prev.filter((s) => s !== status),
      );
    }
  };

  const handleSelectAllContracts = () => {
    setSelectedContractStatuses([...allContractStatuses]);
  };

  const handleSelectNoneContracts = () => {
    setSelectedContractStatuses([]);
  };

  const handleSelectAllApplications = () => {
    setSelectedApplicationStatuses([...allApplicationStatuses]);
  };

  const handleSelectNoneApplications = () => {
    setSelectedApplicationStatuses([]);
  };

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

  const hasContracts = filteredContracts && filteredContracts.length > 0;
  const hasApplications =
    filteredApplications && filteredApplications.length > 0;
  const showCreatorsList =
    app?.status === "active" && !hasContracts && !hasApplications;

  const totalSelectedStatuses =
    selectedContractStatuses.length + selectedApplicationStatuses.length;
  const totalAvailableStatuses =
    allContractStatuses.length + allApplicationStatuses.length;

  console.log(selectedContractStatuses);
  console.log(selectedApplicationStatuses);

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {!showCreatorsList && (
              <Button
                variant="default"
                onClick={() => setShowFindCreatorsDialog(true)}
              >
                <Users className="w-4 h-4 mr-2" />
                Find Creators
              </Button>
            )}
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
          <div className="flex items-center gap-4 ml-auto">
            {/* Status Filter */}
            {totalAvailableStatuses > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Filter className="h-4 w-4 mr-2" />
                    Filter ({totalSelectedStatuses}/{totalAvailableStatuses})
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="left" className="w-64">
                  <DropdownMenuLabel>Filter by Status</DropdownMenuLabel>
                  <DropdownMenuSeparator />

                  {/* Contract Statuses Section */}
                  {allContractStatuses.length > 0 && (
                    <>
                      <DropdownMenuLabel className="text-xs font-medium text-primary/80">
                        Contract Statuses
                      </DropdownMenuLabel>

                      <div className="flex items-center justify-between px-2 py-1">
                        <Button
                          onClick={handleSelectAllContracts}
                          variant="ghost"
                          size="sm"
                          className="text-xs h-6 px-2"
                        >
                          All
                        </Button>
                        <Button
                          onClick={handleSelectNoneContracts}
                          variant="ghost"
                          size="sm"
                          className="text-xs h-6 px-2"
                        >
                          None
                        </Button>
                      </div>

                      {allContractStatuses.map((status) => (
                        <DropdownMenuCheckboxItem
                          key={`contract-${status}`}
                          checked={selectedContractStatuses.includes(status)}
                          onCheckedChange={(checked) =>
                            handleContractStatusToggle(status, checked)
                          }
                        >
                          <div className="flex items-center space-x-2">
                            <StatusBadge status={status} />
                            <span className="sr-only">
                              {status.replace("_", " ")}
                            </span>
                          </div>
                        </DropdownMenuCheckboxItem>
                      ))}

                      {allApplicationStatuses.length > 0 && (
                        <DropdownMenuSeparator />
                      )}
                    </>
                  )}

                  {/* Application Statuses Section */}
                  {allApplicationStatuses.length > 0 && (
                    <>
                      <DropdownMenuLabel className="text-xs font-medium text-primary/80">
                        Application Statuses
                      </DropdownMenuLabel>

                      <div className="flex items-center justify-between px-2 py-1">
                        <Button
                          onClick={handleSelectAllApplications}
                          variant="ghost"
                          size="sm"
                          className="text-xs h-6 px-2"
                        >
                          All
                        </Button>
                        <Button
                          onClick={handleSelectNoneApplications}
                          variant="ghost"
                          size="sm"
                          className="text-xs h-6 px-2"
                        >
                          None
                        </Button>
                      </div>

                      {allApplicationStatuses.map((status) => (
                        <DropdownMenuCheckboxItem
                          key={`application-${status}`}
                          checked={selectedApplicationStatuses.includes(status)}
                          onCheckedChange={(checked) =>
                            handleApplicationStatusToggle(status, checked)
                          }
                        >
                          <div className="flex items-center space-x-2">
                            <StatusBadge status={status} />
                            <span className="sr-only">
                              {status.replace("_", " ")}
                            </span>
                          </div>
                        </DropdownMenuCheckboxItem>
                      ))}
                    </>
                  )}

                  <DropdownMenuSeparator />

                  <div className="px-2 py-1 text-xs text-muted-foreground">
                    Contracts: {filteredContracts.length} of{" "}
                    {contracts?.length || 0}
                    <br />
                    Applications: {filteredApplications.length} of{" "}
                    {applications?.length || 0}
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Button
              variant="secondary"
              onClick={() => setEditingApp(!editingApp)}
            >
              Edit Brief & TestFlight
            </Button>
          </div>
        </div>

        {showCreatorsList && (
          <CreatorsList
            appId={appId as Id<"apps">}
            onCreatorClick={handleApplicationClick}
          />
        )}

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
                  {filteredApplications?.filter(
                    (app) => app.status === "pending",
                  ).length > 0 && (
                    <span className="ml-2 px-2 py-0.5 text-xs bg-primary/10 rounded-full">
                      {
                        filteredApplications.filter(
                          (app) => app.status === "pending",
                        ).length
                      }
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="contracts" className="mt-0">
                <div className="rounded-lg border border-border bg-card">
                  <div className="overflow-x-auto">
                    {!filteredContracts || filteredContracts.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12">
                        <p className="mb-4 text-lg text-primary/60">
                          {selectedContractStatuses.length === 0
                            ? "No contract status selected"
                            : "No contracts found"}
                        </p>
                        <p className="text-sm text-primary/60">
                          {selectedContractStatuses.length === 0
                            ? "Please select at least one contract status to view partnerships"
                            : "No partnerships match the selected status filters"}
                        </p>
                      </div>
                    ) : (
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
                          ) : (
                            filteredContracts.map((partnership) => (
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
                                  <StatusBadge status={partnership.status} />
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                  {filteredContracts &&
                    filteredContracts.length > 0 &&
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
                    {!filteredApplications ||
                    filteredApplications.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12">
                        <p className="mb-4 text-lg text-primary/60">
                          {selectedApplicationStatuses.length === 0
                            ? "No application status selected"
                            : "No applications found"}
                        </p>
                        <p className="text-sm text-primary/60">
                          {selectedApplicationStatuses.length === 0
                            ? "Please select at least one application status to view applications"
                            : "No applications match the selected status filters"}
                        </p>
                      </div>
                    ) : (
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
                          ) : (
                            filteredApplications.map((partnership) => (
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
                                  <StatusBadge status={partnership.status} />
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                  {filteredApplications &&
                    filteredApplications.length > 0 &&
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
                    {!filteredContracts || filteredContracts.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12">
                        <p className="mb-4 text-lg text-primary/60">
                          {selectedContractStatuses.length === 0
                            ? "No contract status selected"
                            : "No contracts found"}
                        </p>
                        <p className="text-sm text-primary/60">
                          {selectedContractStatuses.length === 0
                            ? "Please select at least one contract status to view partnerships"
                            : "No partnerships match the selected status filters"}
                        </p>
                      </div>
                    ) : (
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
                          ) : (
                            filteredContracts.map((partnership) => (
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
                                  <StatusBadge status={partnership.status} />
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
              {hasApplications && (
                <div className="rounded-lg border border-border bg-card">
                  <div className="overflow-x-auto">
                    {!filteredApplications ||
                    filteredApplications.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12">
                        <p className="mb-4 text-lg text-primary/60">
                          {selectedApplicationStatuses.length === 0
                            ? "No application status selected"
                            : "No applications found"}
                        </p>
                        <p className="text-sm text-primary/60">
                          {selectedApplicationStatuses.length === 0
                            ? "Please select at least one application status to view applications"
                            : "No applications match the selected status filters"}
                        </p>
                      </div>
                    ) : (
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
                          ) : (
                            filteredApplications.map((partnership) => (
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
                                  <StatusBadge status={partnership.status} />
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      </div>
    </div>
  );
}
