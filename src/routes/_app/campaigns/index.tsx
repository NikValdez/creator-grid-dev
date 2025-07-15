import { ExternalLink, Loader2 } from "lucide-react";

import { Route as ApplyForPartnershipRoute } from "@/routes/_app/_auth/dashboard/_layout.partnerships.apply";
import { Button } from "@/components/ui/button";
import CampaignVideos from "@/components/Apps/CampaignVideos";
import { Card } from "@/components/ui/card";
import { Id } from "@cvx/_generated/dataModel";
import PlatformIcon from "@/components/Generic/PlatformIcon";
import { api } from "@cvx/_generated/api";
import { convexQuery } from "@convex-dev/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useAccount } from "@/state/useAccount";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/_app/campaigns/")({
  component: PublicCampaignView,
  validateSearch: (search: Record<string, unknown>) => {
    const campaignId = search.campaignId as string;
    return {
      campaignId: campaignId as Id<"campaigns">,
    };
  },
});

function PublicCampaignView() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const { campaignId } = search;

  const { data: campaign, isLoading } = useQuery(
    convexQuery(api.campaigns.getPublicCampaignInfo, {
      campaignId,
    }),
  );

  if (isLoading) {
    return (
      <div className="absolute inset-0 flex h-full w-full items-center justify-center">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-primary">
            Campaign not found
          </h1>
          <p className="mt-2 text-primary/60">
            The campaign you're looking for doesn't exist or has been removed.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl p-8">
      <div className="space-y-8">
        <div>
          <h2 className="text-2xl font-bold text-primary">
            {campaign.type === "challenge"
              ? "Join the Challenge"
              : "Partnership Opportunity"}
          </h2>
          <p className="text-base text-primary/60">
            Partner with {campaign.app.name}
          </p>
        </div>

        <Card className="p-6">
          <div className="flex items-center gap-3">
            <img
              className="h-8 w-8 rounded-full object-cover"
              alt={campaign.app.name}
              src={campaign.app.logo}
            />
            <div>
              <h3 className="text-xl font-semibold text-primary">
                {campaign.app.name}
              </h3>
              <p className="text-sm text-primary/60">
                {campaign.app.description}
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-6">
            <div>
              <h4 className="font-medium text-primary">
                What We're Looking For
              </h4>
              <p className="mt-2 text-sm text-primary/60">
                {campaign.creatorBrief}
              </p>
            </div>

            {/* Campaign Marketing Videos */}
            {campaign.videos && campaign.videos.length > 0 && (
              <CampaignVideos videos={campaign.videos} title="Videos" />
            )}

            {/* Allowed Platforms */}
            {campaign.allowedChannels &&
              campaign.allowedChannels.length > 0 && (
                <div>
                  <h4 className="font-medium text-primary">
                    Allowed Platforms
                  </h4>
                  <div className="mt-2 flex gap-3">
                    {campaign.allowedChannels.map((channel) => (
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
            {campaign.predefinedCpm && (
              <div>
                <h4 className="font-medium text-primary">Payment Rate</h4>
                <div className="mt-2 flex items-center gap-2 px-3 py-2 bg-green-50 dark:bg-green-900/20 rounded-lg">
                  <span className="text-sm text-green-800 dark:text-green-300">
                    ${campaign.predefinedCpm} CPM (per 1,000 views)
                  </span>
                </div>
              </div>
            )}

            {/* Validation Requirements */}
            {campaign.validationRequirements && (
              <div>
                <h4 className="font-medium text-primary">
                  Content Requirements
                </h4>
                <div className="mt-2 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                  <p className="text-sm text-blue-800 dark:text-blue-300">
                    {campaign.validationRequirements}
                  </p>
                </div>
              </div>
            )}

            {(campaign.budgetCpmMin ||
              campaign.budgetCpmMax ||
              campaign.budgetFlatFeeMin ||
              campaign.budgetFlatFeeMax) && (
              <div>
                <h4 className="font-medium text-primary">Budget</h4>
                <div className="mt-2 space-y-2">
                  {(campaign.budgetCpmMin || campaign.budgetCpmMax) && (
                    <p className="text-sm text-primary/60">
                      CPM: ${campaign.budgetCpmMin ?? 0} - $
                      {campaign.budgetCpmMax}
                    </p>
                  )}
                  {(campaign.budgetFlatFeeMin || campaign.budgetFlatFeeMax) && (
                    <p className="text-sm text-primary/60">
                      Flat Fee: ${campaign.budgetFlatFeeMin ?? 0} - $
                      {campaign.budgetFlatFeeMax}
                    </p>
                  )}
                </div>
              </div>
            )}

            {(campaign.app.iosAppStoreLink ||
              campaign.app.androidAppStoreLink ||
              campaign.app.testflight) && (
              <div>
                <h4 className="font-medium text-primary">Try the App</h4>
                <div className="mt-2 flex flex-wrap gap-3">
                  {campaign.app.iosAppStoreLink && (
                    <a
                      href={campaign.app.iosAppStoreLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-primary/60 hover:text-primary"
                    >
                      <ExternalLink className="h-4 w-4" />
                      App Store
                    </a>
                  )}
                  {campaign.app.androidAppStoreLink && (
                    <a
                      href={campaign.app.androidAppStoreLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-primary/60 hover:text-primary"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Play Store
                    </a>
                  )}
                  {campaign.app.testflight && (
                    <a
                      href={campaign.app.testflight}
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

        <Button
          className="w-full"
          onClick={() => {
            // Store the campaign ID for after authentication
            const { setPendingCampaignId } = useAccount.getState();
            setPendingCampaignId(campaign._id);

            navigate({
              to: ApplyForPartnershipRoute.fullPath,
              search: { selectedCampaignId: campaign._id },
            });
          }}
        >
          {campaign.type === "challenge"
            ? "Enroll Now"
            : "Apply for Partnership"}
        </Button>
      </div>
    </div>
  );
}
