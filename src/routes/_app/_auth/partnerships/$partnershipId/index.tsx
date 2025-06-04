import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  FileText,
  Link as LinkIcon,
  Loader2,
  Mail,
  Phone,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ContractDetails,
  PartnershipTermsDialog,
} from "@/components/Partnership/PartnershipTermsDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { formatCurrency, formatDate } from "@/utils/format";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ContractTermsData } from "@/components/Partnership/ContractTermsForm";
import { ConvexError } from "convex/values";
import { ERRORS } from "~/errors";
import FloatingChat from "@/components/Chat/FloatingChat";
import { Id } from "@cvx/_generated/dataModel";
import { PartnershipDocumentUpload } from "@/components/Partnership/PartnershipDocumentUpload";
import { PartnershipFeedbackVideos } from "@/components/Partnership/VideoFeedback/PartnershipFeedbackVideos";
import { PartnershipPerformance } from "@/components/Partnership/PartnershipPerformance";
import { Route as PartnershipsRoute } from "@/routes/_app/_auth/dashboard/_layout.partnerships.index";
import { PayoutCalculator } from "@/components/Partnership/PayoutCalculator";
import StatusBadge from "@/components/Generic/StatusBadge";
import { api } from "@cvx/_generated/api";
import { cn } from "@/utils/misc";
import siteConfig from "~/site.config";
import { useAccount } from "@/state/useAccount";
import { useToast } from "@/components/ui/use-toast";

export const Route = createFileRoute(
  "/_app/_auth/partnerships/$partnershipId/",
)({
  component: PartnershipDetails,
  validateSearch: (search: Record<string, unknown>) => {
    // URL search params support:
    // - tab: "overview" | "performance" | "videos" (sets active tab)
    // - projectId: string (opens specific video project when tab=videos)
    // - versionId: string (opens specific version when projectId is also specified)
    //
    // Examples:
    // - ?tab=videos - opens videos tab
    // - ?tab=videos&projectId=123 - opens videos tab with project 123 selected
    // - ?tab=videos&projectId=123&versionId=456 - opens project 123 with version 456
    return {
      tab: (search.tab as string) || undefined,
      projectId: (search.projectId as string) || undefined,
      versionId: (search.versionId as string) || undefined,
    };
  },
  //TODO: make sure you can't access this page if you're not the creator or one of the founder
  beforeLoad: () => ({
    title: `${siteConfig.siteTitle} - Partnership Details`,
    headerTitle: "Partnership Details",
    headerDescription: "View and manage partnership details.",
  }),
});

// Update ContractDetails interface to match new structure
export interface NewContractDetails extends ContractTermsData {}

function PartnershipDetails() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const { partnershipId } = Route.useParams();

  // Initialize activeTab from URL search params
  const [activeTab, setActiveTab] = useState(search.tab || "overview");
  const [showContractForm, setShowContractForm] = useState(false);
  const [showDocumentUpload, setShowDocumentUpload] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [contractDetails, setContractDetails] = useState<ContractDetails>({
    startDate: Date.now(),
    endDate: Date.now() + 90 * 24 * 60 * 60 * 1000, // 90 days from now
    currency: "usd",
    requiredVideos: {
      count: 1,
      duration: 30, // 30 days default
    },
    flatFee: {
      perVideo: 0,
    },
    cpmRate: {
      type: "perVideo",
      threshold: 0,
      rate: 0,
      cutoffPeriod: 10, // Default cutoff period
    },
  });

  const { toast } = useToast();
  const { appId, creatorId } = useAccount();

  // Update activeTab when search params change
  useEffect(() => {
    if (search.tab && search.tab !== activeTab) {
      setActiveTab(search.tab);
    }
  }, [search.tab]);

  // Update URL when activeTab changes
  const handleTabChange = (newTab: string) => {
    setActiveTab(newTab);
    navigate({
      to: ".",
      search: (prev: {
        tab?: string;
        projectId?: string;
        versionId?: string;
      }) => ({
        ...prev,
        tab: newTab,
        // Clear project/version params when switching away from videos tab
        ...(newTab !== "videos"
          ? { projectId: undefined, versionId: undefined }
          : {}),
      }),
      replace: true,
    });
  };

  const { mutateAsync: terminatePartnership } = useMutation({
    mutationFn: useConvexMutation(api.partnerships.terminatePartnership),
  });

  const {
    mutateAsync: createUpdatePartnership,
    isPending: isCreatingPartnership,
  } = useMutation({
    mutationFn: useConvexMutation(api.partnerships.createUpdatePartnership),
  });

  const { mutateAsync: approvePartnership } = useMutation({
    mutationFn: useConvexMutation(api.partnerships.approvePartnership),
  });

  const { data: partnership, isLoading: isLoadingPartnership } = useQuery(
    convexQuery(api.partnerships.getPartnership, {
      partnershipId: partnershipId as Id<"creatorContracts">,
    }),
  );

  const { data: creator } = useQuery(
    convexQuery(api.creators.getCreatorByCreatorId, {
      creatorId: partnership?.partnership.creatorId,
    }),
  );

  const { mutateAsync: removeDocument } = useMutation({
    mutationFn: useConvexMutation(
      api.partnerships.removeDocumentFromPartnership,
    ),
  });

  // Combine real partnership data with mock data for the full contract interface
  const contract = useMemo(() => {
    if (!partnership) return null;

    // Priority: use new fields first, fallback to legacy fields
    const flatFeePerVideo =
      partnership.partnership.flatFee?.perVideo ??
      partnership.partnership.flatFeePerVideo ??
      0;
    const cpm =
      partnership.partnership.cpmRate?.rate ?? partnership.partnership.cpm ?? 0;
    const minimumViewsRequired =
      partnership.partnership.cpmRate?.threshold ??
      partnership.partnership.minimumViewsRequiredPerVideo ??
      0;
    const maximumPaymentCap =
      partnership.partnership.cpmRate?.maxPayout ??
      partnership.partnership.maximumPaymentCapPerVideo ??
      0;
    const requiredVideoCount =
      partnership.partnership.requiredVideos?.count ??
      partnership.partnership.requiredVideoCount ??
      1;

    return {
      status: partnership.partnership.status,
      contractTerms: {
        flatFeePerVideo,
        cpm,
        minimumViewsRequiredPerVideo: minimumViewsRequired,
        maximumPaymentCapPerVideo: maximumPaymentCap,
        currency: partnership.partnership.currency || "usd",
      },
      deliverables: {
        requiredVideoCount,
      },
      documents: partnership.partnership.documents,
      timeline: [
        {
          date: new Date(partnership.partnership.startDate).toISOString(),
          event: "Contract Start",
          status: "completed" as const,
        },
        {
          date: new Date(partnership.partnership.endDate).toISOString(),
          event: "Contract End",
          status:
            new Date(partnership.partnership.endDate) < new Date()
              ? ("completed" as const)
              : ("upcoming" as const),
        },
      ],
      founderContact: {
        name: partnership.founder?.name,
        email: partnership.founder?.email,
        phone: partnership.founder?.phone,
      },
      creator: {
        id: partnership.creator.creatorId,
        name: partnership.creator.name,
        profilePicture: partnership.creator.image,
      },
      performance: true,
      rejectionReason: undefined,
    };
  }, [partnership]);

  useEffect(() => {
    if (partnership) {
      // Priority: use new fields first, fallback to legacy fields
      const requiredVideos = partnership.partnership.requiredVideos || {
        count: partnership.partnership.requiredVideoCount || 1,
        duration: 30, // Default to 30 days for legacy data
      };

      const flatFee =
        partnership.partnership.flatFee ||
        (partnership.partnership.flatFeePerVideo
          ? {
              perVideo: partnership.partnership.flatFeePerVideo,
            }
          : undefined);

      const cpmRate =
        partnership.partnership.cpmRate ||
        (partnership.partnership.cpm ||
        partnership.partnership.minimumViewsRequiredPerVideo
          ? {
              type: "perVideo" as const,
              threshold:
                partnership.partnership.minimumViewsRequiredPerVideo || 0,
              rate: partnership.partnership.cpm || 0,
              maxPayout: partnership.partnership.maximumPaymentCapPerVideo,
              cutoffPeriod: 10, // Default for legacy data
            }
          : undefined);

      setContractDetails({
        startDate: partnership.partnership.startDate,
        endDate: partnership.partnership.endDate,
        currency: partnership.partnership.currency,
        requiredVideos,
        flatFee,
        cpmRate,
      });
    }
  }, [partnership]);

  // Handle URL navigation for videos
  const handleVideoNavigation = (projectId?: string, versionId?: string) => {
    navigate({
      to: ".",
      search: (prev: {
        tab?: string;
        projectId?: string;
        versionId?: string;
      }) => ({
        ...prev,
        tab: "videos",
        projectId: projectId || undefined,
        versionId: versionId || undefined,
      }),
      replace: true,
    });
  };

  const handleRemoveDocument = async (documentName: string) => {
    try {
      await removeDocument({
        partnershipId: partnershipId as Id<"creatorContracts">,
        documentName,
      });
      toast({
        title: "Document removed",
        description: "The document has been removed successfully",
      });
    } catch (error) {
      toast({
        title: "Error removing document",
        description: "There was an error removing the document",
        variant: "destructive",
      });
    }
  };

  const handleAcceptTerms = async () => {
    try {
      await approvePartnership({
        partnershipId: partnershipId as Id<"creatorContracts">,
      });
      toast({
        title: "Congratulations!",
        description:
          "The partnership has been approved. You can now start creating content for the app.",
      });
      setShowConfirmDialog(false);
    } catch (error) {
      toast({
        title: "Error approving partnership",
        description:
          error instanceof ConvexError
            ? error.data
            : ERRORS.SOMETHING_WENT_WRONG,
        variant: "destructive",
      });
    }
  };

  if (isLoadingPartnership) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary/60" />
      </div>
    );
  }

  if (!partnership || !contract) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="text-lg text-primary/60">Partnership not found</div>
      </div>
    );
  }

  const renderMainContent = () => {
    if (contract.status === "pendingApproval") {
      return (
        <Card className="col-span-2">
          <div className="flex flex-col items-center justify-center p-12 space-y-6">
            <h2 className="text-lg font-medium text-primary text-center">
              Partnership Pending
            </h2>
            <p className="mt-2 text-center text-sm text-primary/60 max-w-md">
              {appId
                ? "Waiting for the creator to approve the partnership terms. You can still edit the terms while waiting for approval."
                : "Please review the partnership terms below. You can accept them or request changes."}
            </p>
            <div className="rounded-lg bg-secondary p-6 w-full max-w-lg space-y-4">
              <div className="grid grid-cols-1 gap-4">
                {/* Flat Fee Per Video */}
                {(contractDetails.flatFee?.perVideo ||
                  contract.contractTerms.flatFeePerVideo > 0) && (
                  <div>
                    <p className="text-sm text-primary/60">
                      Flat Fee Per Video
                    </p>
                    <p className="text-sm font-medium text-primary">
                      {formatCurrency(
                        contractDetails.flatFee?.perVideo ||
                          contract.contractTerms.flatFeePerVideo,
                      )}
                    </p>
                  </div>
                )}

                {/* Time Period Fee (Monthly/Recurring) */}
                {contractDetails.flatFee?.timePeriod && (
                  <div>
                    <p className="text-sm text-primary/60">
                      {Math.abs(
                        (contractDetails.endDate - contractDetails.startDate) /
                          (1000 * 60 * 60 * 24) -
                          contractDetails.flatFee.timePeriod.days,
                      ) <= 1
                        ? "One Time Payment"
                        : `Flat Fee per ${contractDetails.flatFee.timePeriod.days} days`}
                    </p>
                    <p className="text-sm font-medium text-primary">
                      {formatCurrency(
                        contractDetails.flatFee.timePeriod.amount,
                      )}
                    </p>
                  </div>
                )}

                {/* CPM Rate */}
                {(contractDetails.cpmRate ||
                  contract.contractTerms.cpm > 0) && (
                  <div>
                    <p className="text-sm text-primary/60">
                      CPM (Cost Per Thousand Views)
                      {contractDetails.cpmRate?.type === "totalViews" &&
                        " - Total Views"}
                      {contractDetails.cpmRate?.type === "perVideo" &&
                        " - Per Video"}
                    </p>
                    <p className="text-sm font-medium text-primary">
                      {formatCurrency(
                        contractDetails.cpmRate?.rate ||
                          contract.contractTerms.cpm,
                        3,
                      )}
                    </p>
                  </div>
                )}

                {/* Minimum Views Threshold */}
                {(contractDetails.cpmRate?.threshold ||
                  contract.contractTerms.minimumViewsRequiredPerVideo > 0) && (
                  <div>
                    <p className="text-sm text-primary/60">
                      Minimum Views Required
                      {contractDetails.cpmRate?.type === "totalViews" &&
                        " (Total)"}
                      {contractDetails.cpmRate?.type === "perVideo" &&
                        " (Per Video)"}
                    </p>
                    <p className="text-sm font-medium text-primary">
                      {(
                        contractDetails.cpmRate?.threshold ||
                        contract.contractTerms.minimumViewsRequiredPerVideo
                      ).toLocaleString()}{" "}
                      views
                    </p>
                  </div>
                )}

                {/* Maximum Payment Cap */}
                {(contractDetails.cpmRate?.maxPayout ||
                  contract.contractTerms.maximumPaymentCapPerVideo > 0) && (
                  <div>
                    <p className="text-sm text-primary/60">
                      Maximum Payment Cap
                      {contractDetails.cpmRate?.type === "totalViews" &&
                        " (Total)"}
                      {contractDetails.cpmRate?.type === "perVideo" &&
                        " (Per Video)"}
                    </p>
                    <p className="text-sm font-medium text-primary">
                      {formatCurrency(
                        contractDetails.cpmRate?.maxPayout ||
                          contract.contractTerms.maximumPaymentCapPerVideo,
                      )}
                    </p>
                  </div>
                )}

                {/* Required Videos */}
                <div>
                  <p className="text-sm text-primary/60">Required Videos</p>
                  <p className="text-sm font-medium text-primary">
                    {contractDetails.requiredVideos.count} video
                    {contractDetails.requiredVideos.count !== 1 ? "s" : ""}
                    {contractDetails.requiredVideos.duration &&
                    Math.abs(
                      (contractDetails.endDate - contractDetails.startDate) /
                        (1000 * 60 * 60 * 24) -
                        contractDetails.requiredVideos.duration,
                    ) <= 1
                      ? " for the duration of the contract"
                      : ` every ${contractDetails.requiredVideos.duration} days`}
                  </p>
                </div>

                {/* Contract Duration */}
                <div>
                  <p className="text-sm text-primary/60">Contract Duration</p>
                  <p className="text-sm font-medium text-primary">
                    {formatDate(
                      new Date(contractDetails.startDate).toISOString(),
                    )}{" "}
                    -{" "}
                    {formatDate(
                      new Date(contractDetails.endDate).toISOString(),
                    )}
                  </p>
                </div>
              </div>

              <div className="mt-6">
                <PayoutCalculator
                  flatFeePerVideo={
                    contractDetails.flatFee?.perVideo ||
                    contract.contractTerms.flatFeePerVideo
                  }
                  cpm={
                    contractDetails.cpmRate?.rate || contract.contractTerms.cpm
                  }
                  minimumViewsRequired={
                    contractDetails.cpmRate?.threshold ||
                    contract.contractTerms.minimumViewsRequiredPerVideo
                  }
                  maximumPaymentCap={
                    contractDetails.cpmRate?.maxPayout ||
                    contract.contractTerms.maximumPaymentCapPerVideo
                  }
                />
              </div>

              {appId ? (
                <Button
                  className="w-full mt-4"
                  variant="outline"
                  onClick={() => setShowContractForm(true)}
                >
                  Edit Terms
                </Button>
              ) : (
                <div className="flex gap-3 mt-4">
                  <Button
                    className="flex-1"
                    onClick={() => setShowConfirmDialog(true)}
                  >
                    Accept Terms
                  </Button>
                  <Button
                    className="flex-1"
                    variant="outline"
                    onClick={() => {
                      setIsChatOpen(true);
                    }}
                  >
                    Request Changes
                  </Button>
                </div>
              )}
            </div>
          </div>
        </Card>
      );
    }

    if (contract.status === "terminated" && creatorId) {
      return (
        <Card className="col-span-2">
          <div className="flex flex-col items-center justify-center p-12 h-full">
            <h2 className="text-lg font-medium text-primary">
              Partnership Application Terminated
            </h2>
            <p className="mt-2 text-center text-sm text-primary/60">
              This partnership has been terminated. Please contact the app owner
              for more information.
            </p>
            <Button className="mt-4" variant="outline">
              Apply Again
            </Button>
          </div>
        </Card>
      );
    }

    if (contract.status === "completed") {
      return (
        <div className="col-span-2 space-y-6">
          <Card>
            <div className="flex items-center justify-between p-6">
              <div className="space-y-2">
                <h2 className="text-lg font-medium text-primary">
                  Partnership Expired
                </h2>
                <p className="text-sm text-primary/60">
                  This partnership has ended. View your historical performance
                  below or contact the app owner to renew.
                </p>
              </div>
              <Button variant="outline">Contact to Renew</Button>
            </div>
          </Card>

          {/* Show historical data for expired partnerships */}
          <Card className="divide-y divide-border">
            <div className="p-6">
              <h2 className="text-lg font-medium text-primary">
                Previous Contract Terms
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-4">
                {/* Flat Fee Per Video */}
                {(contractDetails.flatFee?.perVideo ||
                  contract.contractTerms.flatFeePerVideo > 0) && (
                  <div>
                    <p className="text-sm text-primary/60">
                      Flat Fee Per Video
                    </p>
                    <p className="text-sm font-medium text-primary">
                      {formatCurrency(
                        contractDetails.flatFee?.perVideo ||
                          contract.contractTerms.flatFeePerVideo,
                      )}
                    </p>
                  </div>
                )}

                {/* Time Period Fee (Monthly/Recurring) */}
                {contractDetails.flatFee?.timePeriod && (
                  <div>
                    <p className="text-sm text-primary/60">
                      {Math.abs(
                        (contractDetails.endDate - contractDetails.startDate) /
                          (1000 * 60 * 60 * 24) -
                          contractDetails.flatFee.timePeriod.days,
                      ) <= 1
                        ? "One Time Payment"
                        : `Flat Fee per ${contractDetails.flatFee.timePeriod.days} days`}
                    </p>
                    <p className="text-sm font-medium text-primary">
                      {formatCurrency(
                        contractDetails.flatFee.timePeriod.amount,
                      )}
                    </p>
                  </div>
                )}

                {/* CPM Rate */}
                {(contractDetails.cpmRate ||
                  contract.contractTerms.cpm > 0) && (
                  <div>
                    <p className="text-sm text-primary/60">
                      CPM (Cost Per Thousand Views)
                      {contractDetails.cpmRate?.type === "totalViews" &&
                        " - Total Views"}
                      {contractDetails.cpmRate?.type === "perVideo" &&
                        " - Per Video"}
                    </p>
                    <p className="text-sm font-medium text-primary">
                      {formatCurrency(
                        contractDetails.cpmRate?.rate ||
                          contract.contractTerms.cpm,
                        3,
                      )}
                    </p>
                  </div>
                )}

                {/* Minimum Views Threshold */}
                {(contractDetails.cpmRate?.threshold ||
                  contract.contractTerms.minimumViewsRequiredPerVideo > 0) && (
                  <div>
                    <p className="text-sm text-primary/60">
                      Minimum Views Required
                      {contractDetails.cpmRate?.type === "totalViews" &&
                        " (Total)"}
                      {contractDetails.cpmRate?.type === "perVideo" &&
                        " (Per Video)"}
                    </p>
                    <p className="text-sm font-medium text-primary">
                      {(
                        contractDetails.cpmRate?.threshold ||
                        contract.contractTerms.minimumViewsRequiredPerVideo
                      ).toLocaleString()}{" "}
                      views
                    </p>
                  </div>
                )}

                {/* Maximum Payment Cap */}
                {(contractDetails.cpmRate?.maxPayout ||
                  contract.contractTerms.maximumPaymentCapPerVideo > 0) && (
                  <div>
                    <p className="text-sm text-primary/60">
                      Maximum Payment Cap
                      {contractDetails.cpmRate?.type === "totalViews" &&
                        " (Total)"}
                      {contractDetails.cpmRate?.type === "perVideo" &&
                        " (Per Video)"}
                    </p>
                    <p className="text-sm font-medium text-primary">
                      {formatCurrency(
                        contractDetails.cpmRate?.maxPayout ||
                          contract.contractTerms.maximumPaymentCapPerVideo,
                      )}
                    </p>
                  </div>
                )}

                {/* Required Videos */}
                <div>
                  <p className="text-sm text-primary/60">Required Videos</p>
                  <p className="text-sm font-medium text-primary">
                    {contractDetails.requiredVideos.count} video
                    {contractDetails.requiredVideos.count !== 1 ? "s" : ""}
                    {contractDetails.requiredVideos.duration &&
                    Math.abs(
                      (contractDetails.endDate - contractDetails.startDate) /
                        (1000 * 60 * 60 * 24) -
                        contractDetails.requiredVideos.duration,
                    ) <= 1
                      ? " for the duration of the contract"
                      : ` every ${contractDetails.requiredVideos.duration} days`}
                  </p>
                </div>

                {/* Contract Duration */}
                <div>
                  <p className="text-sm text-primary/60">Contract Duration</p>
                  <p className="text-sm font-medium text-primary">
                    {formatDate(
                      new Date(contractDetails.startDate).toISOString(),
                    )}{" "}
                    -{" "}
                    {formatDate(
                      new Date(contractDetails.endDate).toISOString(),
                    )}
                  </p>
                </div>
              </div>
            </div>
            {contract.deliverables && (
              <div className="p-6">
                <h2 className="text-lg font-medium text-primary">
                  Previous Deliverables
                </h2>
                <div className="mt-4 space-y-4">
                  <div className="rounded-lg bg-secondary p-4">
                    <p className="font-medium text-primary">
                      {contractDetails.requiredVideos.count} video
                      {contractDetails.requiredVideos.count !== 1 ? "s" : ""}
                      {contractDetails.requiredVideos.duration &&
                      Math.abs(
                        (contractDetails.endDate - contractDetails.startDate) /
                          (1000 * 60 * 60 * 24) -
                          contractDetails.requiredVideos.duration,
                      ) <= 1
                        ? " for the duration of the contract"
                        : ` every ${contractDetails.requiredVideos.duration} days`}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      );
    }

    // For active contracts, show the regular content
    return (
      <Card className="col-span-2 divide-y divide-border">
        <div className="p-6">
          <h2 className="text-lg font-medium text-primary">Contract Terms</h2>
          <div className="mt-4 grid grid-cols-1 gap-4">
            {/* Flat Fee Per Video */}
            {(contractDetails.flatFee?.perVideo ||
              contract.contractTerms.flatFeePerVideo > 0) && (
              <div>
                <p className="text-sm text-primary/60">Flat Fee Per Video</p>
                <p className="text-sm font-medium text-primary">
                  {formatCurrency(
                    contractDetails.flatFee?.perVideo ||
                      contract.contractTerms.flatFeePerVideo,
                  )}
                </p>
              </div>
            )}

            {/* Time Period Fee (Monthly/Recurring) */}
            {contractDetails.flatFee?.timePeriod && (
              <div>
                <p className="text-sm text-primary/60">
                  {Math.abs(
                    (contractDetails.endDate - contractDetails.startDate) /
                      (1000 * 60 * 60 * 24) -
                      contractDetails.flatFee.timePeriod.days,
                  ) <= 1
                    ? "One Time Payment"
                    : `Flat Fee per ${contractDetails.flatFee.timePeriod.days} days`}
                </p>
                <p className="text-sm font-medium text-primary">
                  {formatCurrency(contractDetails.flatFee.timePeriod.amount)}
                </p>
              </div>
            )}

            {/* CPM Rate */}
            {(contractDetails.cpmRate || contract.contractTerms.cpm > 0) && (
              <div>
                <p className="text-sm text-primary/60">
                  CPM (Cost Per Thousand Views)
                  {contractDetails.cpmRate?.type === "totalViews" &&
                    " - Total Views"}
                  {contractDetails.cpmRate?.type === "perVideo" &&
                    " - Per Video"}
                </p>
                <p className="text-sm font-medium text-primary">
                  {formatCurrency(
                    contractDetails.cpmRate?.rate || contract.contractTerms.cpm,
                    3,
                  )}
                </p>
              </div>
            )}

            {/* Minimum Views Threshold */}
            {(contractDetails.cpmRate?.threshold ||
              contract.contractTerms.minimumViewsRequiredPerVideo > 0) && (
              <div>
                <p className="text-sm text-primary/60">
                  Minimum Views Required
                  {contractDetails.cpmRate?.type === "totalViews" && " (Total)"}
                  {contractDetails.cpmRate?.type === "perVideo" &&
                    " (Per Video)"}
                </p>
                <p className="text-sm font-medium text-primary">
                  {(
                    contractDetails.cpmRate?.threshold ||
                    contract.contractTerms.minimumViewsRequiredPerVideo
                  ).toLocaleString()}{" "}
                  views
                </p>
              </div>
            )}

            {/* Maximum Payment Cap */}
            {(contractDetails.cpmRate?.maxPayout ||
              contract.contractTerms.maximumPaymentCapPerVideo > 0) && (
              <div>
                <p className="text-sm text-primary/60">
                  Maximum Payment Cap
                  {contractDetails.cpmRate?.type === "totalViews" && " (Total)"}
                  {contractDetails.cpmRate?.type === "perVideo" &&
                    " (Per Video)"}
                </p>
                <p className="text-sm font-medium text-primary">
                  {formatCurrency(
                    contractDetails.cpmRate?.maxPayout ||
                      contract.contractTerms.maximumPaymentCapPerVideo,
                  )}
                </p>
              </div>
            )}

            {/* Required Videos */}
            <div>
              <p className="text-sm text-primary/60">Required Videos</p>
              <p className="text-sm font-medium text-primary">
                {contractDetails.requiredVideos.count} video
                {contractDetails.requiredVideos.count !== 1 ? "s" : ""}
                {contractDetails.requiredVideos.duration &&
                Math.abs(
                  (contractDetails.endDate - contractDetails.startDate) /
                    (1000 * 60 * 60 * 24) -
                    contractDetails.requiredVideos.duration,
                ) <= 1
                  ? " for the duration of the contract"
                  : ` every ${contractDetails.requiredVideos.duration} days`}
              </p>
            </div>

            {/* Contract Duration */}
            <div>
              <p className="text-sm text-primary/60">Contract Duration</p>
              <p className="text-sm font-medium text-primary">
                {formatDate(new Date(contractDetails.startDate).toISOString())}{" "}
                - {formatDate(new Date(contractDetails.endDate).toISOString())}
              </p>
            </div>
          </div>

          <div className="mt-6">
            <PayoutCalculator
              flatFeePerVideo={
                contractDetails.flatFee?.perVideo ||
                contract.contractTerms.flatFeePerVideo
              }
              cpm={contractDetails.cpmRate?.rate || contract.contractTerms.cpm}
              minimumViewsRequired={
                contractDetails.cpmRate?.threshold ||
                contract.contractTerms.minimumViewsRequiredPerVideo
              }
              maximumPaymentCap={
                contractDetails.cpmRate?.maxPayout ||
                contract.contractTerms.maximumPaymentCapPerVideo
              }
            />
          </div>
        </div>

        {contract.deliverables && (
          <div className="p-6">
            <h2 className="text-lg font-medium text-primary">Deliverables</h2>
            <div className="mt-4 space-y-4">
              <div className="rounded-lg bg-secondary p-4">
                <p className="font-medium text-primary">
                  {contractDetails.requiredVideos.count} video
                  {contractDetails.requiredVideos.count !== 1 ? "s" : ""}
                  {contractDetails.requiredVideos.duration &&
                  Math.abs(
                    (contractDetails.endDate - contractDetails.startDate) /
                      (1000 * 60 * 60 * 24) -
                      contractDetails.requiredVideos.duration,
                  ) <= 1
                    ? " for the duration of the contract"
                    : ` every ${contractDetails.requiredVideos.duration} days`}
                </p>
              </div>
            </div>
          </div>
        )}

        {contract.timeline && (
          <div className="p-6">
            <h2 className="text-lg font-medium text-primary">
              Contract Timeline
            </h2>
            <div className="mt-4 space-y-4">
              {contract.timeline.map((event, index) => (
                <div
                  key={index}
                  className="flex items-center gap-4 rounded-lg bg-secondary p-4"
                >
                  <Calendar className="h-5 w-5 text-primary/60" />
                  <div>
                    <p className="font-medium text-primary">{event.event}</p>
                    <p className="text-sm text-primary/60">
                      {formatDate(event.date)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "ml-auto rounded-full px-3 py-1 text-xs",
                      event.status === "completed"
                        ? "bg-green-500/10 text-green-500"
                        : event.status === "upcoming"
                          ? "bg-blue-500/10 text-blue-500"
                          : "bg-primary/10 text-primary",
                    )}
                  >
                    {event.status.charAt(0).toUpperCase() +
                      event.status.slice(1)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="w-full">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (window.history.length >= 1) {
                  console.log("window.history.length", window.history.length);
                  window.history.back();
                } else {
                  navigate({
                    to: PartnershipsRoute.fullPath,
                  });
                }
              }}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex flex-col">
              <div className="flex items-center gap-3">
                <img
                  className="h-8 w-8 rounded-full object-cover"
                  alt={partnership?.app?.name}
                  src={partnership?.app?.logo}
                />
                <h1 className="text-2xl font-semibold text-primary">
                  {partnership?.app?.name} Partnership
                </h1>
              </div>
            </div>
          </div>
          <StatusBadge status={contract.status} />
        </div>

        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          className="w-full mt-4"
        >
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            {contract.status === "active" && contract.performance && (
              <TabsTrigger value="performance">Performance</TabsTrigger>
            )}
            {contract.status === "active" && (
              <TabsTrigger value="videos">Videos</TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="overview">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {renderMainContent()}

              {/* Sidebar */}
              <div className="space-y-6 ">
                {appId && (
                  <Card>
                    <div className="p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="text-lg font-medium text-primary">
                          Actions
                        </h2>
                      </div>
                      <div className="flex flex-col gap-2">
                        <Button
                          className="w-full"
                          onClick={() => setShowDocumentUpload(true)}
                          onMouseEnter={() => {
                            console.log("mouse enter");
                          }}
                        >
                          <Upload className="h-4 w-4 mr-2" />
                          Upload Document
                        </Button>
                        {contract.status === "active" && (
                          <Button
                            variant="destructive"
                            className="w-full"
                            onClick={async () => {
                              try {
                                await terminatePartnership({
                                  partnershipId:
                                    partnershipId as Id<"creatorContracts">,
                                });
                                toast({
                                  title: "Contract terminated",
                                  description:
                                    "The contract has been terminated successfully",
                                });
                              } catch (error) {
                                console.error(error);
                                toast({
                                  title: "Error terminating contract",
                                  description:
                                    error instanceof ConvexError
                                      ? error.data
                                      : ERRORS.SOMETHING_WENT_WRONG,
                                  variant: "destructive",
                                });
                              }
                            }}
                          >
                            Terminate Contract
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                )}

                {contract.documents && (
                  <Card>
                    <div className="p-6">
                      <h2 className="text-lg font-medium text-primary">
                        Documents
                      </h2>
                      <div className="mt-4 space-y-4">
                        {contract.documents.map((doc, index) => (
                          <div
                            key={index}
                            className="flex items-center gap-3 rounded-lg bg-secondary p-3"
                          >
                            <FileText className="h-5 w-5 text-primary/60" />
                            <div className="flex-1 truncate">
                              <p className="truncate text-sm font-medium text-primary">
                                {doc.name}
                              </p>
                              <p className="text-xs text-primary/60">
                                Uploaded{" "}
                                {formatDate(
                                  new Date(doc.uploadedDate).toISOString(),
                                )}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button variant="ghost" size="icon" asChild>
                                <Link
                                  to={
                                    typeof doc.url === "string"
                                      ? doc.url
                                      : `/api/storage/${doc.url}`
                                  }
                                  target="_blank"
                                >
                                  <LinkIcon className="h-4 w-4" />
                                </Link>
                              </Button>
                              {appId && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleRemoveDocument(doc.name)}
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card>
                )}

                {appId && (
                  <Card>
                    <div className="p-6">
                      <h2 className="text-lg font-medium text-primary">
                        Creator
                      </h2>
                      <div className="mt-4">
                        <Button
                          variant="ghost"
                          className="w-full justify-between"
                          asChild
                        >
                          <Link to={`/creators/${contract.creator.id}`}>
                            <div className="flex items-center gap-3">
                              <img
                                src={contract.creator.profilePicture}
                                alt={contract.creator.name}
                                className="h-8 w-8 rounded-full"
                              />
                              <span className="text-sm font-medium">
                                {contract.creator.name}
                              </span>
                            </div>
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </Card>
                )}

                {creatorId && (
                  <Card>
                    <div className="p-6">
                      <h2 className="text-lg font-medium text-primary">
                        Contact
                      </h2>
                      <div className="mt-4 grid grid-cols-1 gap-4">
                        <div className="rounded-lg bg-secondary p-4">
                          <p className="text-sm text-primary/60">Name</p>
                          <p className="text-sm font-medium text-primary">
                            {contract.founderContact.name}
                          </p>
                        </div>
                        <div className="rounded-lg bg-secondary p-4">
                          <p className="text-sm text-primary/60">Email</p>
                          <p className="flex items-center gap-2 text-sm font-medium text-primary">
                            <Mail className="h-4 w-4" />
                            {contract.founderContact.email}
                          </p>
                        </div>
                        {contract.founderContact.phone && (
                          <div className="rounded-lg bg-secondary p-4">
                            <p className="text-sm text-primary/60">Phone</p>
                            <p className="flex items-center gap-2 text-sm font-medium text-primary">
                              <Phone className="h-4 w-4" />
                              {contract.founderContact.phone}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                )}
              </div>
            </div>
          </TabsContent>

          {contract.status === "active" && contract.performance && (
            <TabsContent value="performance">
              <PartnershipPerformance
                contractId={partnershipId as Id<"creatorContracts">}
                requiredVideoCount={
                  partnership?.partnership.requiredVideos?.count ||
                  partnership?.partnership.requiredVideoCount ||
                  1
                }
                flatFeePerVideo={
                  partnership?.partnership.flatFee?.perVideo ||
                  partnership?.partnership.flatFeePerVideo ||
                  0
                }
                cpm={
                  partnership?.partnership.cpmRate?.rate ||
                  partnership?.partnership.cpm ||
                  0
                }
                minimumViewsRequiredPerVideo={
                  partnership?.partnership.cpmRate?.threshold ||
                  partnership?.partnership.minimumViewsRequiredPerVideo ||
                  0
                }
                maximumPaymentCapPerVideo={
                  partnership?.partnership.cpmRate?.maxPayout ||
                  partnership?.partnership.maximumPaymentCapPerVideo ||
                  0
                }
              />
            </TabsContent>
          )}

          {contract.status === "active" && (
            <TabsContent value="videos">
              <PartnershipFeedbackVideos
                contractId={partnershipId as Id<"creatorContracts">}
                initialProjectId={search.projectId}
                initialVersionId={search.versionId}
                onNavigate={handleVideoNavigation}
              />
            </TabsContent>
          )}
        </Tabs>

        {/* Add FloatingChat component */}
        {partnership?.app?._id && creator && (
          <FloatingChat
            creator={creator}
            appId={partnership?.app?._id}
            isChatOpen={isChatOpen}
            setIsChatOpen={setIsChatOpen}
          />
        )}
      </div>

      <PartnershipDocumentUpload
        open={showDocumentUpload}
        onOpenChange={setShowDocumentUpload}
        partnershipId={partnershipId as Id<"creatorContracts">}
      />

      <PartnershipTermsDialog
        open={showContractForm}
        onOpenChange={setShowContractForm}
        contractDetails={contractDetails}
        onContractDetailsChange={(newDetails: ContractDetails) => {
          setContractDetails(newDetails);
        }}
        onSubmit={async () => {
          try {
            await createUpdatePartnership({
              partnershipId: partnershipId as Id<"creatorContracts">,
              startDate: contractDetails.startDate,
              endDate: contractDetails.endDate,
              currency: contractDetails.currency,
              requiredVideos: contractDetails.requiredVideos,
              flatFee: contractDetails.flatFee,
              cpmRate: contractDetails.cpmRate
                ? {
                    ...contractDetails.cpmRate,
                    cutoffPeriod: contractDetails.cpmRate.cutoffPeriod,
                  }
                : undefined,
            });
            setShowContractForm(false);
            toast({
              title: "Contract updated",
              description: "The contract has been updated successfully",
            });
          } catch (error) {
            console.error(error);
            toast({
              title: "Error updating contract",
              description:
                error instanceof ConvexError
                  ? error.data
                  : ERRORS.SOMETHING_WENT_WRONG,
            });
          }
        }}
        isSubmitting={isCreatingPartnership}
        title="Edit Contract Terms"
        description="Update the terms for the partnership contract. The creator will need to approve these changes."
        submitButtonText="Update Terms"
      />

      {/* Confirmation Dialog */}
      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Partnership</DialogTitle>
            <DialogDescription>
              You are about to enter into a partnership agreement with{" "}
              {partnership?.app?.name}. This will create a binding contract
              between you and the app. Please make sure you have reviewed all
              terms and conditions before proceeding.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowConfirmDialog(false)}
            >
              Cancel
            </Button>
            <Button onClick={handleAcceptTerms}>Confirm & Accept Terms</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
