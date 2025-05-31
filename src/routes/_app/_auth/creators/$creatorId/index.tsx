import { ChevronLeft, Mail, Phone } from "lucide-react";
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
import { Link, createFileRoute } from "@tanstack/react-router";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import {
  formatDate,
  formatNumber,
  getStatusColor,
  getStatusDisplayText,
} from "@/utils/format";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { ConvexError } from "convex/values";
import FloatingChat from "@/components/Chat/FloatingChat";
import { Id } from "@cvx/_generated/dataModel";
import PlatformIcon from "@/components/Generic/PlatformIcon";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { cn } from "@/utils/misc";
import { useAccount } from "@/state/useAccount";
import { useToast } from "@/components/ui/use-toast";

export const Route = createFileRoute("/_app/_auth/creators/$creatorId/")({
  component: CreatorProfile,
  beforeLoad: async ({ context, params }) => {
    const creator = await context.queryClient.ensureQueryData(
      convexQuery(api.creators.getCreatorByCreatorId, {
        creatorId: params.creatorId as Id<"creators">,
      }),
    );
    return { creator };
  },
});

function CreatorProfile() {
  const { creatorId } = Route.useParams();
  const { appId } = useAccount();
  const { creator } = Route.useRouteContext();
  const { toast } = useToast();
  const { mutateAsync: rejectApplication } = useMutation({
    mutationFn: useConvexMutation(api.applications.rejectApplication),
  });
  const { mutateAsync: createPartnership, isPending: isCreatingPartnership } =
    useMutation({
      mutationFn: useConvexMutation(api.partnerships.createUpdatePartnership),
    });
  const [showContractForm, setShowContractForm] = useState(false);
  const [contractDetails, setContractDetails] = useState<ContractDetails>({
    startDate: Date.now(),
    endDate: Date.now() + 90 * 24 * 60 * 60 * 1000, // 90 days from now
    currency: "usd",
    requiredVideoCount: 1,
  });
  const [showRejectionDialog, setShowRejectionDialog] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [selectedApplicationId, setSelectedApplicationId] = useState<
    string | null
  >(null);
  const [isChatOpen, setIsChatOpen] = useState(false);

  // Check if this specific creator has an active contract for this app
  const { data: creatorContractsAndApplications } = useQuery(
    convexQuery(api.partnerships.getCreatorPartnershipsAndApplicationsWithApp, {
      creatorId: creatorId as Id<"creators">,
      appId: appId as Id<"apps">,
    }),
  );

  const isAbleToInviteCreator = useMemo(() => {
    return (
      appId &&
      !creatorContractsAndApplications?.creatorApplications.length &&
      !creatorContractsAndApplications?.creatorPartnerships.length
    );
  }, [appId, creatorContractsAndApplications]);

  // Determine display order based on relevance
  const { shouldShowPartnershipsFirst } = useMemo(() => {
    const partnerships =
      creatorContractsAndApplications?.creatorPartnerships || [];
    const applications =
      creatorContractsAndApplications?.creatorApplications || [];

    // Check if there's an active partnership (assuming active means not rejected/terminated)
    const hasActive = partnerships.some(
      (p) =>
        p.status && !["rejected", "terminated", "expired"].includes(p.status),
    );

    // Check if there's a pending application
    const hasPending = applications.some((app) => app.status === "pending");

    // Show partnerships first if there's an active partnership
    // Otherwise show applications first only if there's a pending application
    const shouldShowPartnershipsFirst = hasActive || !hasPending;

    return {
      shouldShowPartnershipsFirst,
      hasActivePartnership: hasActive,
      hasPendingApplication: hasPending,
    };
  }, [creatorContractsAndApplications]);

  if (!creator) {
    return <div>Creator not found</div>;
  }

  const handleApplicationAction = async (
    action: "approve" | "reject",
    applicationId: string,
  ) => {
    if (action === "approve") {
      setSelectedApplicationId(applicationId);
      setShowContractForm(true);
    } else {
      setSelectedApplicationId(applicationId);
      setShowRejectionDialog(true);
    }
  };

  const handleRejectConfirm = async () => {
    if (!selectedApplicationId || !rejectionReason.trim()) return;

    try {
      await rejectApplication({
        applicationId: selectedApplicationId as Id<"creatorApplications">,
        rejectionReason: rejectionReason.trim(),
      });
      setShowRejectionDialog(false);
      setRejectionReason("");
      setSelectedApplicationId(null);
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof ConvexError
            ? error.data
            : "Failed to reject application",
        variant: "destructive",
      });
    }
  };

  const handleContractSubmit = async () => {
    if (!selectedApplicationId && !isAbleToInviteCreator) {
      toast({
        title: "Error",
        description: "No application selected",
        variant: "destructive",
      });
      return;
    }

    try {
      await createPartnership({
        creatorId: creatorId as Id<"creators">,
        appId: appId as Id<"apps">,
        creatorApplicationId:
          (selectedApplicationId as Id<"creatorApplications">) ?? undefined,
        startDate: new Date(contractDetails.startDate).getTime(),
        endDate: new Date(contractDetails.endDate).getTime(),
        currency: contractDetails.currency,
        requiredVideoCount: contractDetails.requiredVideoCount,
        flatFeePerVideo: contractDetails.flatFeePerVideo,
        cpm: contractDetails.cpm,
        minimumViewsRequiredPerVideo:
          contractDetails.minimumViewsRequiredPerVideo,
        maximumPaymentCapPerVideo: contractDetails.maximumPaymentCapPerVideo,
      });

      toast({
        title: "Success",
        description: "Partnership proposal sent successfully",
      });

      setShowContractForm(false);
      setSelectedApplicationId(null);
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error
            ? error.message
            : "Failed to send partnership proposal",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="h-screen w-full overflow-y-auto bg-secondary px-6 py-8 dark:bg-black [&::-webkit-scrollbar]:hidden [-ms-overflow-style:'none'] [scrollbar-width:'none']">
      <div className="mx-auto flex w-full max-w-screen-xl flex-col gap-8">
        {/* Back Button */}
        <Button
          variant="ghost"
          className="flex w-fit items-center gap-2 text-primary/60 hover:text-primary"
          onClick={() => window.history.back()}
        >
          <ChevronLeft className="h-4 w-4" />
          Back
        </Button>

        {/* Profile Header */}
        <div className="flex flex-col rounded-lg border border-border bg-card">
          <div className="flex flex-row items-start justify-between p-6">
            {/* Left Column - Image and Info */}
            <div className="flex flex-row gap-6 flex-1 min-w-0 pr-4">
              <img
                src={creator.profileImage}
                alt={creator.name}
                className="h-24 w-24 rounded-full shrink-0 border-2 border-border"
              />

              <div className="flex-1 min-w-0">
                <div className="flex flex-col gap-2">
                  <h1 className="text-2xl font-bold text-primary truncate">
                    {creator.name}
                  </h1>
                  <p className="text-sm text-primary/60 line-clamp-2">
                    {creator.bio}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-3">
                  {creator.youtubeHandles?.map((youtube) => (
                    <a
                      href={`https://www.youtube.com/results?search_query=${youtube.handle}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-primary/60 hover:text-primary transition-colors text-sm"
                    >
                      <PlatformIcon platform="youtube" />
                      <span>@{youtube.handle}</span>
                      <span className="text-xs text-primary/60">
                        {formatNumber(youtube.followers)}
                      </span>
                    </a>
                  ))}
                  {creator.instagramHandles?.map((instagram) => (
                    <a
                      href={`https://www.instagram.com/${instagram.handle}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-primary/60 hover:text-primary transition-colors text-sm"
                    >
                      <PlatformIcon platform="instagram" />
                      <span>@{instagram.handle}</span>
                      <span className="text-xs text-primary/60">
                        {formatNumber(instagram.followers)}
                      </span>
                    </a>
                  ))}
                  {creator.tiktokHandles?.map((tiktok) => (
                    <a
                      href={`https://www.tiktok.com/@${tiktok.handle}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary text-primary/60 hover:text-primary transition-colors text-sm"
                    >
                      <PlatformIcon platform="tiktok" />
                      <span>@{tiktok.handle}</span>
                      <span className="text-xs text-primary/60">
                        {formatNumber(tiktok.followers)}
                      </span>
                    </a>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-primary/60">
                  <div className="flex items-center gap-1.5">
                    <Mail className="h-4 w-4" />
                    <span className="break-all">{creator.email}</span>
                  </div>
                  {creator.phone && (
                    <div className="flex items-center gap-1.5">
                      <Phone className="h-4 w-4" />
                      <span>{creator.phone}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Show Invite Creator button if there are no applications or partnerships */}
        {isAbleToInviteCreator && (
          <div className="flex justify-center">
            <Button
              size="lg"
              onClick={() => setShowContractForm(true)}
              className="w-full max-w-md"
            >
              Invite Creator
            </Button>
          </div>
        )}

        {/* Conditionally render partnerships or applications first based on relevance */}
        {shouldShowPartnershipsFirst ? (
          <>
            {/* Partnerships Section */}
            <div className="rounded-lg border border-border bg-card">
              <div className="border-b border-border p-6">
                <h2 className="text-xl font-medium text-primary">
                  Partnerships
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-border bg-secondary">
                    <tr>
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
                    {creatorContractsAndApplications?.creatorPartnerships
                      .length ? (
                      creatorContractsAndApplications.creatorPartnerships.map(
                        (partnership) => {
                          return (
                            <tr
                              key={partnership._id}
                              className="cursor-pointer hover:bg-secondary/50 transition-colors"
                            >
                              <Link
                                to="/partnerships/$partnershipId"
                                params={{ partnershipId: partnership._id }}
                                className="contents"
                              >
                                <td className="px-6 py-4 text-sm text-primary">
                                  {partnership.startDate
                                    ? formatDate(
                                        new Date(
                                          partnership.startDate,
                                        ).toISOString(),
                                      )
                                    : "-"}
                                </td>
                                <td className="px-6 py-4 text-sm text-primary">
                                  {partnership.endDate
                                    ? formatDate(
                                        new Date(
                                          partnership.endDate,
                                        ).toISOString(),
                                      )
                                    : "-"}
                                </td>
                                <td className="px-6 py-4 text-sm">
                                  <span
                                    className={cn(
                                      "font-medium",
                                      getStatusColor(partnership.status),
                                    )}
                                  >
                                    {getStatusDisplayText(partnership.status)}
                                  </span>
                                </td>
                              </Link>
                            </tr>
                          );
                        },
                      )
                    ) : (
                      <tr>
                        <td
                          colSpan={3}
                          className="px-6 py-4 text-sm text-primary/60 text-center"
                        >
                          No past partnerships found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Applications Section */}
            {creatorContractsAndApplications?.creatorApplications.map(
              (application) => {
                return (
                  <div
                    key={application._id}
                    className="rounded-lg border border-border bg-card mb-4"
                  >
                    <div className="border-b border-border p-6">
                      <div className="flex justify-between items-center">
                        <h2 className="text-xl font-medium text-primary">
                          Application
                        </h2>
                        <span
                          className={cn(
                            "px-3 py-1 rounded-full text-sm font-medium",
                            application.status === "pending"
                              ? "bg-yellow-500/10 text-yellow-500"
                              : application.status === "approved"
                                ? "bg-green-500/10 text-green-500"
                                : "bg-red-500/10 text-red-500",
                          )}
                        >
                          {application.status.charAt(0).toUpperCase() +
                            application.status.slice(1)}
                        </span>
                      </div>
                      <p className="text-sm text-primary/60 mt-2">
                        Submitted on{" "}
                        {formatDate(
                          new Date(application._creationTime).toISOString(),
                        )}
                      </p>
                    </div>
                    <div className="p-6">
                      {application.message && (
                        <div className="mb-6">
                          <h3 className="mb-2 font-medium text-primary">
                            Message
                          </h3>
                          <p className="text-primary/60">
                            {application.message}
                          </p>
                        </div>
                      )}

                      <div className="mb-6">
                        <h3 className="mb-2 font-medium text-primary">
                          Application Videos
                        </h3>
                        <ul className="list-inside list-disc space-y-2">
                          {application.links?.map((link, i) => (
                            <li key={i}>
                              <a
                                href={link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-500 hover:text-blue-600"
                              >
                                {link}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {application.status === "pending" && (
                        <div className="flex gap-4">
                          <Button
                            onClick={() =>
                              handleApplicationAction(
                                "approve",
                                application._id,
                              )
                            }
                            disabled={showContractForm}
                          >
                            Set Terms
                          </Button>
                          <Button
                            onClick={() =>
                              handleApplicationAction("reject", application._id)
                            }
                            variant="destructive"
                            disabled={showContractForm}
                          >
                            Reject Application
                          </Button>
                        </div>
                      )}

                      {application.status === "rejected" &&
                        application.rejectionReason && (
                          <div className="mt-4 p-4 rounded-lg bg-red-500/10">
                            <h3 className="font-medium text-primary mb-2">
                              Rejection Reason
                            </h3>
                            <p className="text-primary/60">
                              {application.rejectionReason}
                            </p>
                          </div>
                        )}
                    </div>
                  </div>
                );
              },
            )}
          </>
        ) : (
          <>
            {/* Applications Section (shown first when there's a pending application and no active partnership) */}
            {creatorContractsAndApplications?.creatorApplications.map(
              (application) => {
                return (
                  <div
                    key={application._id}
                    className="rounded-lg border border-border bg-card mb-4"
                  >
                    <div className="border-b border-border p-6">
                      <div className="flex justify-between items-center">
                        <h2 className="text-xl font-medium text-primary">
                          Application
                        </h2>
                        <span
                          className={cn(
                            "px-3 py-1 rounded-full text-sm font-medium",
                            application.status === "pending"
                              ? "bg-yellow-500/10 text-yellow-500"
                              : application.status === "approved"
                                ? "bg-green-500/10 text-green-500"
                                : "bg-red-500/10 text-red-500",
                          )}
                        >
                          {application.status.charAt(0).toUpperCase() +
                            application.status.slice(1)}
                        </span>
                      </div>
                      <p className="text-sm text-primary/60 mt-2">
                        Submitted on{" "}
                        {formatDate(
                          new Date(application._creationTime).toISOString(),
                        )}
                      </p>
                    </div>
                    <div className="p-6">
                      {application.message && (
                        <div className="mb-6">
                          <h3 className="mb-2 font-medium text-primary">
                            Message
                          </h3>
                          <p className="text-primary/60">
                            {application.message}
                          </p>
                        </div>
                      )}

                      <div className="mb-6">
                        <h3 className="mb-2 font-medium text-primary">
                          Application Videos
                        </h3>
                        <ul className="list-inside list-disc space-y-2">
                          {application.links?.map((link, i) => (
                            <li key={i}>
                              <a
                                href={link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-500 hover:text-blue-600"
                              >
                                {link}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {application.status === "pending" && (
                        <div className="flex gap-4">
                          <Button
                            onClick={() =>
                              handleApplicationAction(
                                "approve",
                                application._id,
                              )
                            }
                            disabled={showContractForm}
                          >
                            Set Terms
                          </Button>
                          <Button
                            onClick={() =>
                              handleApplicationAction("reject", application._id)
                            }
                            variant="destructive"
                            disabled={showContractForm}
                          >
                            Reject Application
                          </Button>
                        </div>
                      )}

                      {application.status === "rejected" &&
                        application.rejectionReason && (
                          <div className="mt-4 p-4 rounded-lg bg-red-500/10">
                            <h3 className="font-medium text-primary mb-2">
                              Rejection Reason
                            </h3>
                            <p className="text-primary/60">
                              {application.rejectionReason}
                            </p>
                          </div>
                        )}
                    </div>
                  </div>
                );
              },
            )}

            {/* Partnerships Section */}
            <div className="rounded-lg border border-border bg-card">
              <div className="border-b border-border p-6">
                <h2 className="text-xl font-medium text-primary">
                  Partnerships
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-border bg-secondary">
                    <tr>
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
                    {creatorContractsAndApplications?.creatorPartnerships
                      .length ? (
                      creatorContractsAndApplications.creatorPartnerships.map(
                        (partnership) => {
                          return (
                            <tr
                              key={partnership._id}
                              className="cursor-pointer hover:bg-secondary/50 transition-colors"
                            >
                              <Link
                                to="/partnerships/$partnershipId"
                                params={{ partnershipId: partnership._id }}
                                className="contents"
                              >
                                <td className="px-6 py-4 text-sm text-primary">
                                  {partnership.startDate
                                    ? formatDate(
                                        new Date(
                                          partnership.startDate,
                                        ).toISOString(),
                                      )
                                    : "-"}
                                </td>
                                <td className="px-6 py-4 text-sm text-primary">
                                  {partnership.endDate
                                    ? formatDate(
                                        new Date(
                                          partnership.endDate,
                                        ).toISOString(),
                                      )
                                    : "-"}
                                </td>
                                <td className="px-6 py-4 text-sm">
                                  <span
                                    className={cn(
                                      "font-medium",
                                      getStatusColor(partnership.status),
                                    )}
                                  >
                                    {getStatusDisplayText(partnership.status)}
                                  </span>
                                </td>
                              </Link>
                            </tr>
                          );
                        },
                      )
                    ) : (
                      <tr>
                        <td
                          colSpan={3}
                          className="px-6 py-4 text-sm text-primary/60 text-center"
                        >
                          No past partnerships found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* Contract Form Dialog */}
        <PartnershipTermsDialog
          open={showContractForm}
          onOpenChange={setShowContractForm}
          contractDetails={contractDetails}
          onContractDetailsChange={setContractDetails}
          onSubmit={handleContractSubmit}
          isSubmitting={isCreatingPartnership}
        />

        {/* Chat Widget */}
        {appId && (
          <FloatingChat
            creator={creator}
            appId={appId}
            isChatOpen={isChatOpen}
            setIsChatOpen={setIsChatOpen}
          />
        )}

        {/* Rejection Dialog */}
        <Dialog
          open={showRejectionDialog}
          onOpenChange={setShowRejectionDialog}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reject Application</DialogTitle>
              <DialogDescription>
                Please provide a reason for rejecting this application. This
                will be shared with the creator.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Textarea
                placeholder="Enter rejection reason..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="min-h-[100px]"
              />
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setShowRejectionDialog(false);
                  setRejectionReason("");
                  setSelectedApplicationId(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleRejectConfirm}
                disabled={!rejectionReason.trim()}
              >
                Confirm Rejection
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
