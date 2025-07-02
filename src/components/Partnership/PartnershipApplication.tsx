import { ChevronLeft, ExternalLink, Loader2 } from "lucide-react";
import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConvexError } from "convex/values";
import { Doc } from "@cvx/_generated/dataModel";
import { ERRORS } from "~/errors";
import { Info } from "lucide-react";
import { Input } from "@/components/ui/input";
import PlatformIcon from "@/components/Generic/PlatformIcon";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { useForm } from "@tanstack/react-form";
import { useToast } from "@/components/ui/use-toast";
import { z } from "zod";

// Validation schema for the application form
const applicationSchema = z.object({
  productDemoVideo1: z.string().url("Please provide a valid URL"),
  productDemoVideo2: z.string().url("Please provide a valid URL").optional(),
  pitchVideo: z.string().url("Please provide a valid URL"),
  additionalInfo: z.string().optional(),
});

type ApplicationData = z.infer<typeof applicationSchema>;

export default function PartnershipApplication({
  selectedCampaign,
  setSelectedCampaign,
}: {
  selectedCampaign: (Doc<"campaigns"> & { app: Doc<"apps"> }) | null;
  setSelectedCampaign: (
    campaign: (Doc<"campaigns"> & { app: Doc<"apps"> }) | null,
  ) => void;
}) {
  const queryClient = useQueryClient();

  const { data: applicationData } = useQuery(
    convexQuery(api.applications.getApplicationAndContractForCampaign, {
      campaignId: selectedCampaign?._id,
    }),
  );

  const applications = applicationData?.applications || [];
  const existingContract = applicationData?.contract;
  const canReapply = applicationData?.canReapply ?? true;

  // Get the most recent application for checking current status
  const mostRecentApplication =
    applications.length > 0 ? applications[0] : null;
  const hasPendingApplication = applications.some(
    (app) => app.status === "pending",
  );

  const { mutateAsync: submitApplication, isPending: isSubmitting } =
    useMutation({
      mutationFn: useConvexMutation(api.applications.submitApplication),
    });

  const { mutateAsync: joinCampaign, isPending: isJoining } = useMutation({
    mutationFn: useConvexMutation(
      api.partnerships.joinCampaignWithoutApplication,
    ),
  });

  const { toast } = useToast();

  const form = useForm<ApplicationData>({
    defaultValues: {
      productDemoVideo1: "",
      productDemoVideo2: undefined,
      pitchVideo: "",
      additionalInfo: undefined,
    },
    onSubmit: async ({ value }) => {
      if (!selectedCampaign) return;

      try {
        const validatedData = applicationSchema.parse(value);

        const links = [
          validatedData.productDemoVideo1,
          validatedData.pitchVideo,
        ];

        if (validatedData.productDemoVideo2) {
          links.push(validatedData.productDemoVideo2);
        }

        await submitApplication({
          campaign: selectedCampaign._id,
          links,
          additionalInfo: validatedData.additionalInfo,
        });

        toast({
          title: "Application submitted successfully",
          description: "You will be notified when your application is reviewed",
        });
      } catch (error) {
        console.error("Submission error:", error);
        toast({
          title: "Failed to submit application",
          description:
            error instanceof ConvexError
              ? error.data
              : ERRORS.SOMETHING_WENT_WRONG,
          variant: "destructive",
        });
      }
    },
  });

  const handleJoinCampaign = async () => {
    if (!selectedCampaign) return;

    try {
      await joinCampaign({
        campaignId: selectedCampaign._id,
      });

      // Invalidate the query to refresh the data and update the UI
      await queryClient.invalidateQueries({
        queryKey: convexQuery(
          api.applications.getApplicationAndContractForCampaign,
          {
            campaignId: selectedCampaign._id,
          },
        ).queryKey,
      });

      toast({
        title: "Successfully joined campaign!",
        description: "You are now part of this campaign. Welcome aboard!",
      });

      // Optionally redirect to the partnership page
      // window.location.href = `/partnerships/${partnershipId}`;
    } catch (error) {
      console.error("Join campaign error:", error);
      toast({
        title: "Failed to join campaign",
        description:
          error instanceof ConvexError
            ? error.data
            : ERRORS.SOMETHING_WENT_WRONG,
        variant: "destructive",
      });
    }
  };

  if (!selectedCampaign) {
    return null;
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center">
        <Button variant="ghost" onClick={() => setSelectedCampaign(null)}>
          <ChevronLeft className="h-4 w-4 mt-1" />
          Back
        </Button>
        <div className="flex-1 text-center">
          <h2 className="text-2xl font-bold text-primary">
            Partnership Application
          </h2>
          <p className="text-base text-primary/60">
            Apply to partner with {selectedCampaign.app.name}
          </p>
        </div>
        <div className="w-[72px]"></div>
      </div>

      <Card className="p-6">
        <div className="flex items-center gap-3">
          <img
            className="h-8 w-8 rounded-full object-cover"
            alt={selectedCampaign.app.name}
            src={selectedCampaign.app.logo}
          />
          <div>
            <h3 className="text-xl font-semibold text-primary">
              {selectedCampaign.name}
            </h3>
            <p className="text-sm text-primary/60">
              {selectedCampaign.app.description}
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-6">
          <div>
            <h4 className="font-medium text-primary">What We're Looking For</h4>
            <p className="mt-2 text-sm text-primary/60">
              {selectedCampaign.creatorBrief}
            </p>
          </div>

          {(selectedCampaign.budgetCpmMin ||
            selectedCampaign.budgetCpmMax ||
            selectedCampaign.budgetFlatFeeMin ||
            selectedCampaign.budgetFlatFeeMax) && (
            <div>
              <h4 className="font-medium text-primary">Budget</h4>
              <div className="mt-2 space-y-2">
                {(selectedCampaign.budgetCpmMin ||
                  selectedCampaign.budgetCpmMax) && (
                  <p className="text-sm text-primary/60">
                    CPM: ${selectedCampaign.budgetCpmMin ?? 0} - $
                    {selectedCampaign.budgetCpmMax}
                  </p>
                )}
                {(selectedCampaign.budgetFlatFeeMin ||
                  selectedCampaign.budgetFlatFeeMax) && (
                  <p className="text-sm text-primary/60">
                    Flat Fee: ${selectedCampaign.budgetFlatFeeMin ?? 0} - $
                    {selectedCampaign.budgetFlatFeeMax}
                  </p>
                )}
              </div>
            </div>
          )}

          {(selectedCampaign.app.iosAppStoreLink ||
            selectedCampaign.app.androidAppStoreLink ||
            selectedCampaign.app.testflight) && (
            <div>
              <h4 className="font-medium text-primary">Try the App</h4>
              <div className="mt-2 flex flex-wrap gap-3">
                {selectedCampaign.app.iosAppStoreLink && (
                  <a
                    href={selectedCampaign.app.iosAppStoreLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary/60 hover:text-primary"
                  >
                    <ExternalLink className="h-4 w-4" />
                    App Store
                  </a>
                )}
                {selectedCampaign.app.androidAppStoreLink && (
                  <a
                    href={selectedCampaign.app.androidAppStoreLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary/60 hover:text-primary"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Play Store
                  </a>
                )}
                {selectedCampaign.app.testflight && (
                  <a
                    href={selectedCampaign.app.testflight}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary/60 hover:text-primary"
                  >
                    <ExternalLink className="h-4 w-4" />
                    TestFlight (Extended Trial)
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* New section for campaigns that don't require applications */}
      {selectedCampaign.applicationNotRequired ? (
        <div className="space-y-6">
          {/* Check if user already has an active partnership */}
          {existingContract &&
          (existingContract.status === "active" ||
            existingContract.status === "pendingApproval") ? (
            <Card className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <h4 className="font-medium text-primary">Partnership Status</h4>
                <span
                  className={`rounded-full px-3 py-1 text-sm capitalize ${
                    existingContract.status === "active"
                      ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-200"
                      : "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-200"
                  }`}
                >
                  {existingContract.status === "pendingApproval"
                    ? "Pending Approval"
                    : existingContract.status}
                </span>
              </div>

              <div className="flex items-center gap-2 rounded-lg bg-green-50 dark:bg-green-900/20 p-3">
                <Info className="h-5 w-5 text-green-600 dark:text-green-400" />
                <div>
                  <p className="text-sm font-medium text-green-800 dark:text-green-300">
                    {existingContract.status === "active"
                      ? "You're already part of this campaign!"
                      : "Partnership pending approval"}
                  </p>
                  <p className="text-sm text-green-700 dark:text-green-400">
                    {existingContract.status === "active"
                      ? "You can start creating content and earning from this campaign."
                      : "Please wait for the partnership terms to be approved."}
                  </p>
                </div>
              </div>

              {/* Show campaign details even for existing partnerships */}
              <div className="mt-4 pt-4 border-t">
                <h5 className="text-sm font-medium text-primary mb-3">
                  Campaign Information
                </h5>

                {/* Allowed Channels */}
                {selectedCampaign.allowedChannels &&
                  selectedCampaign.allowedChannels.length > 0 && (
                    <div className="mb-3">
                      <h6 className="text-xs font-medium text-primary/80 mb-2">
                        Allowed Platforms
                      </h6>
                      <div className="flex gap-2">
                        {selectedCampaign.allowedChannels.map((channel) => (
                          <div
                            key={channel}
                            className="flex items-center gap-1 px-2 py-1 bg-muted rounded text-xs"
                          >
                            <PlatformIcon platform={channel} />
                            <span className="capitalize">{channel}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Predefined CPM */}
                {selectedCampaign.predefinedCpm && (
                  <div className="mb-3">
                    <h6 className="text-xs font-medium text-primary/80 mb-2">
                      Payment Rate
                    </h6>
                    <div className="px-2 py-1 bg-green-50 dark:bg-green-900/20 rounded text-xs text-green-800 dark:text-green-300">
                      ${selectedCampaign.predefinedCpm} CPM (per 1,000 views)
                    </div>
                  </div>
                )}

                {/* Validation Requirements */}
                {selectedCampaign.validationRequirements && (
                  <div className="mb-3">
                    <h6 className="text-xs font-medium text-primary/80 mb-2">
                      Content Requirements
                    </h6>
                    <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded text-xs text-blue-800 dark:text-blue-300">
                      {selectedCampaign.validationRequirements}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          ) : (
            /* Show join campaign UI if no active partnership */
            <>
              {/* Campaign Requirements Card */}
              <Card className="p-6">
                <h3 className="font-medium text-primary mb-4 text-lg">
                  Campaign Details
                </h3>

                {/* Allowed Channels */}
                {selectedCampaign.allowedChannels &&
                  selectedCampaign.allowedChannels.length > 0 && (
                    <div className="mb-4">
                      <h5 className="text-sm font-medium text-primary mb-2">
                        Allowed Platforms
                      </h5>
                      <div className="flex gap-3">
                        {selectedCampaign.allowedChannels.map((channel) => (
                          <div
                            key={channel}
                            className="flex items-center gap-2 px-3 py-2 bg-muted rounded-lg"
                          >
                            <PlatformIcon platform={channel} />
                            <span className="text-sm font-medium capitalize">
                              {channel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Predefined CPM */}
                {selectedCampaign.predefinedCpm && (
                  <div className="mb-4">
                    <h5 className="text-sm font-medium text-primary mb-2">
                      Payment Rate
                    </h5>
                    <div className="flex items-center gap-2 px-3 py-2 bg-green-50 dark:bg-green-900/20 rounded-lg">
                      <span className="text-sm text-green-800 dark:text-green-300">
                        ${selectedCampaign.predefinedCpm} CPM (per 1,000 views)
                      </span>
                    </div>
                  </div>
                )}

                {/* Validation Requirements */}
                {selectedCampaign.validationRequirements && (
                  <div className="mb-4">
                    <h5 className="text-sm font-medium text-primary mb-2">
                      Content Requirements
                    </h5>
                    <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                      <p className="text-sm text-blue-800 dark:text-blue-300">
                        {selectedCampaign.validationRequirements}
                      </p>
                    </div>
                  </div>
                )}

                {/* Join Campaign Section */}
                <div className="mt-6 pt-6 border-t">
                  <div className="text-center">
                    <h5 className="text-lg font-semibold text-primary mb-2">
                      Ready to Join?
                    </h5>
                    <p className="text-sm text-primary/60 mb-4">
                      No application required! You can join this campaign
                      instantly and start creating content.
                    </p>
                    <Button
                      onClick={handleJoinCampaign}
                      disabled={isJoining}
                      className="w-full max-w-md text-lg py-6"
                      size="lg"
                    >
                      {isJoining ? (
                        <>
                          <Loader2 className="animate-spin mr-2" />
                          Joining Campaign...
                        </>
                      ) : (
                        "Join Campaign"
                      )}
                    </Button>
                  </div>
                </div>
              </Card>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Show application history if there are previous applications */}
          {applications.length > 0 && (
            <Card className="space-y-4 p-6">
              <h4 className="font-medium text-primary">Application History</h4>
              <p className="text-sm text-primary/60 mb-4">
                {hasPendingApplication
                  ? "Your application history for this campaign (you have a pending application):"
                  : "Your previous applications for this campaign:"}
              </p>
              <div className="space-y-4">
                {applications.map((application, index) => (
                  <div
                    key={application._id}
                    className={`border-l-2 pl-4 ${
                      application.status === "pending"
                        ? "border-yellow-400"
                        : "border-border"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <h5 className="text-sm font-medium text-primary">
                        Application #{applications.length - index}
                        {application.status === "pending" && (
                          <span className="ml-2 text-xs text-yellow-600 dark:text-yellow-400">
                            (Current)
                          </span>
                        )}
                      </h5>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-primary/60">
                          {new Date(
                            application._creationTime,
                          ).toLocaleDateString()}
                        </span>
                        <span
                          className={`rounded-full px-2 py-1 text-xs capitalize ${
                            application.status === "pending"
                              ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-200"
                              : application.status === "approved"
                                ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-200"
                                : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-200"
                          }`}
                        >
                          {application.status}
                        </span>
                      </div>
                    </div>

                    {application.status === "rejected" &&
                      application.rejectionReason && (
                        <div className="mb-2 flex items-center gap-2 rounded-lg bg-destructive/10 p-2">
                          <Info className="h-4 w-4 text-destructive" />
                          <p className="text-xs text-destructive">
                            {application.rejectionReason}
                          </p>
                        </div>
                      )}

                    {application.message && (
                      <div className="mb-2">
                        <p className="text-xs font-medium text-primary/80 mb-1">
                          Additional Info:
                        </p>
                        <p className="text-xs text-primary/60">
                          {application.message}
                        </p>
                      </div>
                    )}

                    <div className="space-y-1">
                      <p className="text-xs font-medium text-primary/80">
                        Submitted Videos:
                      </p>
                      {application.links?.map((link, linkIndex) => (
                        <a
                          key={linkIndex}
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-primary/60 hover:text-primary"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Video {linkIndex + 1}
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {mostRecentApplication && !canReapply ? (
            <Card className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <h4 className="font-medium text-primary">
                  {hasPendingApplication
                    ? "Current Application Status"
                    : "Application Status"}
                </h4>
                <span
                  className={`rounded-full px-3 py-1 text-sm capitalize ${
                    mostRecentApplication.status === "pending"
                      ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-200"
                      : mostRecentApplication.status === "approved"
                        ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-200"
                        : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-200"
                  }`}
                >
                  {mostRecentApplication.status}
                </span>
              </div>
              {mostRecentApplication.status === "rejected" &&
                mostRecentApplication.rejectionReason && (
                  <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3">
                    <Info className="h-5 w-5 text-destructive" />
                    <p className="text-sm font-medium text-destructive">
                      {mostRecentApplication.rejectionReason}
                    </p>
                  </div>
                )}
              <div className="flex flex-col gap-4">
                {mostRecentApplication.status === "pending" && (
                  <div className="flex items-center gap-2 rounded-lg bg-blue-50 dark:bg-blue-900/20 p-3">
                    <Info className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    <p className="text-sm text-blue-800 dark:text-blue-300">
                      Your application is being reviewed. You cannot submit a
                      new application while one is pending.
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <h5 className="text-sm font-medium text-primary">
                    Submitted Videos
                  </h5>
                  <div className="flex flex-col gap-2">
                    {mostRecentApplication.links?.map((link, i) => (
                      <a
                        key={i}
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 text-sm text-primary/60 hover:text-primary"
                      >
                        <ExternalLink className="h-4 w-4" />
                        {link}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          ) : (
            <div className="space-y-6">
              {existingContract && canReapply && (
                <Card className="space-y-4 p-6">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium text-primary">
                      Previous Partnership
                    </h4>
                    <span
                      className={`rounded-full px-3 py-1 text-sm capitalize ${
                        existingContract.status === "completed"
                          ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-200"
                          : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-200"
                      }`}
                    >
                      {existingContract.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg bg-blue-50 dark:bg-blue-900/20 p-3">
                    <Info className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    <p className="text-sm text-blue-800 dark:text-blue-300">
                      Your previous partnership has{" "}
                      {existingContract.status === "completed"
                        ? "completed"
                        : "ended"}
                      . You can submit a new application below.
                    </p>
                  </div>
                </Card>
              )}

              {/* Show application form only if user can reapply */}
              {canReapply ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    form.handleSubmit();
                  }}
                  className="space-y-6"
                >
                  <div className="space-y-6">
                    <div className="space-y-4">
                      <div>
                        <h4 className="font-medium text-primary">
                          Product Demo Videos
                        </h4>
                        <p className="text-sm text-primary/60">
                          Create 1-2 unpublished YouTube Shorts demonstrating
                          how you would promote {selectedCampaign.app.name}
                        </p>
                      </div>

                      <form.Field
                        name="productDemoVideo1"
                        validators={{
                          onChange: ({ value }) => {
                            try {
                              applicationSchema.shape.productDemoVideo1.parse(
                                value,
                              );
                              return undefined;
                            } catch (error) {
                              if (error instanceof z.ZodError) {
                                return error.errors[0].message;
                              }
                              return "Invalid URL format";
                            }
                          },
                        }}
                        children={(field) => (
                          <div className="flex flex-col gap-1.5">
                            <Input
                              placeholder="YouTube link to your first demo video (required)"
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) =>
                                field.handleChange(e.target.value)
                              }
                              className={`bg-transparent ${
                                field.state.meta.errors.length > 0 &&
                                "border-destructive focus-visible:ring-destructive"
                              }`}
                            />
                            {field.state.meta.errors.length > 0 && (
                              <span className="text-sm text-destructive">
                                {field.state.meta.errors.join(" ")}
                              </span>
                            )}
                          </div>
                        )}
                      />

                      <form.Field
                        name="productDemoVideo2"
                        validators={{
                          onChange: ({ value }) => {
                            if (!value) return undefined;
                            try {
                              applicationSchema.shape.productDemoVideo2.parse(
                                value,
                              );
                              return undefined;
                            } catch (error) {
                              if (error instanceof z.ZodError) {
                                return error.errors[0].message;
                              }
                              return "Invalid URL format";
                            }
                          },
                        }}
                        children={(field) => (
                          <div className="flex flex-col gap-1.5">
                            <Input
                              placeholder="YouTube link to your second demo video (optional)"
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) =>
                                field.handleChange(e.target.value)
                              }
                              className={`bg-transparent ${
                                field.state.meta.errors.length > 0 &&
                                "border-destructive focus-visible:ring-destructive"
                              }`}
                            />
                            {field.state.meta.errors.length > 0 && (
                              <span className="text-sm text-destructive">
                                {field.state.meta.errors.join(" ")}
                              </span>
                            )}
                          </div>
                        )}
                      />

                      <div>
                        <h4 className="font-medium text-primary">
                          Talking Head Video
                        </h4>
                        <p className="text-sm text-primary/60">
                          Share a video of yourself explaining why you're
                          interested in partnering with{" "}
                          {selectedCampaign.app.name}
                        </p>
                      </div>

                      <form.Field
                        name="pitchVideo"
                        validators={{
                          onChange: ({ value }) => {
                            try {
                              applicationSchema.shape.pitchVideo.parse(value);
                              return undefined;
                            } catch (error) {
                              if (error instanceof z.ZodError) {
                                return error.errors[0].message;
                              }
                              return "Invalid URL format";
                            }
                          },
                        }}
                        children={(field) => (
                          <div className="flex flex-col gap-1.5">
                            <Input
                              placeholder="YouTube link to your pitch video (required)"
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) =>
                                field.handleChange(e.target.value)
                              }
                              className={`bg-transparent ${
                                field.state.meta.errors.length > 0 &&
                                "border-destructive focus-visible:ring-destructive"
                              }`}
                            />
                            {field.state.meta.errors.length > 0 && (
                              <span className="text-sm text-destructive">
                                {field.state.meta.errors.join(" ")}
                              </span>
                            )}
                          </div>
                        )}
                      />
                    </div>
                  </div>

                  <div>
                    <h4 className="font-medium text-primary">Anything Else?</h4>
                    <p className="text-sm text-primary/60">
                      Share any additional information that might be relevant to
                      your application
                    </p>

                    <form.Field
                      name="additionalInfo"
                      children={(field) => (
                        <div className="mt-2 flex flex-col gap-1.5">
                          <Textarea
                            placeholder="Additional information (optional)"
                            value={field.state.value}
                            onBlur={field.handleBlur}
                            onChange={(e) => field.handleChange(e.target.value)}
                            className="bg-transparent"
                            rows={4}
                          />
                        </div>
                      )}
                    />
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      "Submit Application"
                    )}
                  </Button>
                </form>
              ) : (
                <Card className="space-y-4 p-6">
                  <div className="flex items-center gap-2 rounded-lg bg-yellow-50 dark:bg-yellow-900/20 p-4">
                    <Info className="h-5 w-5 text-yellow-600 dark:text-yellow-400" />
                    <div>
                      <p className="text-sm font-medium text-yellow-800 dark:text-yellow-300">
                        Cannot Submit New Application
                      </p>
                      <p className="text-sm text-yellow-700 dark:text-yellow-400">
                        {hasPendingApplication
                          ? "You have a pending application that needs to be reviewed first."
                          : "You have an active partnership and cannot submit a new application."}
                      </p>
                    </div>
                  </div>
                </Card>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
