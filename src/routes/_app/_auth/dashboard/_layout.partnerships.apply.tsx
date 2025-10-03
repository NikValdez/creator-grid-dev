import { Doc, Id } from "@cvx/_generated/dataModel";
import { ExternalLink, Info, Sparkles } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { usePaginatedQuery, useQuery } from "convex/react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import FloatingChat from "@/components/Chat/FloatingChat";
import { Input } from "@/components/ui/input";
import PartnershipApplication from "@/components/Partnership/PartnershipApplication";
import { api } from "@cvx/_generated/api";
import siteConfig from "~/site.config";
import { useAccount } from "@/state/useAccount";
import { useAction } from "convex/react";
import { useMixpanel } from "@/hooks";

export const Route = createFileRoute(
  "/_app/_auth/dashboard/_layout/partnerships/apply",
)({
  component: ApplyPartnership,
  beforeLoad: () => ({
    title: `${siteConfig.siteTitle} - Apply for Partnership`,
    // headerTitle: "Partnership Application",
    // headerDescription: "Apply to partner with a brand",
  }),
  validateSearch: (search: Record<string, unknown>) => {
    return {
      selectedCampaignId:
        (search.selectedCampaignId as Id<"campaigns"> | undefined) || undefined,
    };
  },
});

function ApplyPartnership() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCampaign, setSelectedCampaign] = useState<
    (Doc<"campaigns"> & { app: Doc<"apps"> }) | null
  >(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [eligibilityCheck, setEligibilityCheck] = useState<{
    loading: boolean;
    eligible: boolean;
    reason?: string;
    creatorCountry?: string;
  }>({ loading: false, eligible: true });

  const navigate = useNavigate();
  const search = Route.useSearch();
  const { selectedCampaignId } = search;
  const mixpanel = useMixpanel();

  const { creatorId, pendingCampaignId, clearPendingCampaignId } = useAccount();

  // Get user data to check placeOfResidence
  const user = useQuery(api.app.getCurrentUser);

  // Check if we should use pending campaign ID and update URL
  useEffect(() => {
    if (!selectedCampaignId && pendingCampaignId) {
      navigate({
        search: { selectedCampaignId: pendingCampaignId },
        replace: true,
      });
      clearPendingCampaignId();
    }
  }, [selectedCampaignId, pendingCampaignId, navigate, clearPendingCampaignId]);

  // Use the campaign ID from URL or pending
  const effectiveCampaignId = selectedCampaignId || pendingCampaignId;

  const creator = useQuery(api.creators.getCreatorByCreatorId, {
    creatorId: creatorId as Id<"creators">,
  });

  const hasPartneredWithApp = useQuery(
    api.helpers.isCampaignFounderOrCampaignCreator,
    {
      accountType: "creator",
      campaignId: effectiveCampaignId,
    },
  );

  const { results: campaignsAvailableForPartnerships } = usePaginatedQuery(
    api.partnerships.getPaginatedCampaignsAvailableForPartnerships,
    {},
    { initialNumItems: 10 },
  );

  // Filter campaigns based on user's country
  const filteredCampaigns = useMemo(() => {
    if (!user?.placeOfResidence || !campaignsAvailableForPartnerships) {
      return campaignsAvailableForPartnerships || [];
    }

    const userCountry = user.placeOfResidence;

    return campaignsAvailableForPartnerships.filter((campaign) => {
      // If no eligible countries specified, show to all
      if (
        !campaign.eligibleCountries ||
        campaign.eligibleCountries.length === 0
      ) {
        return true;
      }
      // Check if user's country is in the eligible countries list
      return campaign.eligibleCountries.includes(userCountry);
    });
  }, [campaignsAvailableForPartnerships, user?.placeOfResidence]);

  // Use the checkCreatorEligibilityForCampaign action
  const checkEligibility = useAction(
    api.campaigns.checkCreatorEligibilityForCampaign,
  );

  useEffect(() => {
    if (effectiveCampaignId && campaignsAvailableForPartnerships.length > 0) {
      const campaign = campaignsAvailableForPartnerships.find(
        (campaign) => campaign._id === effectiveCampaignId,
      );
      if (campaign) {
        setSelectedCampaign(campaign);

        // Check eligibility for this campaign
        const checkCampaignEligibility = async () => {
          setEligibilityCheck({ loading: true, eligible: true });
          try {
            const result = await checkEligibility({ campaignId: campaign._id });
            setEligibilityCheck({
              loading: false,
              eligible: result.eligible,
              reason: result.reason,
              creatorCountry: result.creatorCountry,
            });
          } catch (error) {
            console.error("Error checking eligibility:", error);
            setEligibilityCheck({
              loading: false,
              eligible: false,
              reason: "Error checking eligibility. Please try again.",
            });
          }
        };

        checkCampaignEligibility();
      }
    } else if (!effectiveCampaignId) {
      // Clear selected campaign when there's no campaign ID
      setSelectedCampaign(null);
      setEligibilityCheck({ loading: false, eligible: true });
    }
  }, [
    effectiveCampaignId,
    campaignsAvailableForPartnerships,
    checkEligibility,
  ]);

  const getCampaignTypeInfo = (type: "CiR" | "influencer" | "challenge") => {
    if (type === "CiR") {
      return {
        label: "Creator-in-residence",
        description: (
          <div className="space-y-2">
            <p className="font-semibold">Creator in Residence (CiR):</p>
            <ul className="space-y-1 text-sm">
              <li>• You'll become a long-term brand ambassador</li>
              <li>
                • <strong>Create and post freely</strong> - just track your
                content on our platform
              </li>
              <li>• Perfect for ongoing partnerships with creative freedom</li>
              <li>• Simple workflow - no waiting for approvals</li>
            </ul>
          </div>
        ),
      };
    } else if (type === "influencer") {
      return {
        label: "Influencer partnership",
        description: (
          <div className="space-y-2">
            <p className="font-semibold">Influencer Campaign:</p>
            <ul className="space-y-1 text-sm">
              <li>• Short-term collaboration for specific campaigns</li>
              <li>
                • <strong>Submit content for approval</strong> before posting
              </li>
              <li>• Get feedback and guidance on your content</li>
              <li>• Great for structured campaigns with clear guidelines</li>
            </ul>
          </div>
        ),
      };
    } else {
      return {
        label: "Challenge campaign",
        description: (
          <div className="space-y-2">
            <p className="font-semibold">Challenge Campaign:</p>
            <ul className="space-y-1 text-sm">
              <li>• Open competition with pre-defined rewards</li>
              <li>
                • <strong>Earn based on performance</strong> - get paid per
                1,000 views
              </li>
              <li>• AI verifies posts automatically against requirements</li>
              <li>• Perfect for viral content and user-generated campaigns</li>
            </ul>
          </div>
        ),
      };
    }
  };

  return (
    <div className="flex h-full w-full flex-col gap-8 bg-secondary p-8 dark:bg-black">
      <div className="mx-auto w-full max-w-3xl">
        {!selectedCampaign ? (
          <div className="space-y-6">
            {filteredCampaigns.length > 0 && (
              <>
                <div className="flex flex-col items-start gap-2">
                  <h2 className="text-2xl font-bold text-primary">
                    Search for an App Campaign
                  </h2>
                  <p className="text-base text-primary/60">
                    Find the app you'd like to partner with
                  </p>
                </div>

                <Input
                  type="text"
                  placeholder="Search campaigns..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-transparent"
                />
              </>
            )}

            <TooltipProvider>
              <div className="space-y-4">
                {filteredCampaigns.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-12 text-center">
                    <div className="rounded-full bg-gradient-to-r from-purple-500/20 to-pink-500/20 p-6 mb-6">
                      <Sparkles className="h-12 w-12 text-purple-500" />
                    </div>
                    <h3 className="text-2xl font-bold text-primary mb-3">
                      No Campaigns in Your Region Yet 🎉
                    </h3>
                    <p className="text-primary/60 max-w-md mb-6">
                      Right now, there are no available campaigns in your
                      country. We'll email you as soon as one becomes available!
                    </p>
                    <p className="text-sm text-primary/50 max-w-md mb-6">
                      In the meantime, level up your content creation skills
                      with our free tools for content creators!
                    </p>
                    <Button
                      onClick={() => {
                        // Track click event in Mixpanel
                        mixpanel.track("Try Grow Studio Click", {
                          source: "No Campaigns Empty State",
                          location: window.location.pathname,
                        });
                        window.open(`${window.location.origin}/grow`, "_blank");
                      }}
                      className="relative bg-gradient-to-r from-purple-500/90 to-pink-500/90 text-white font-medium rounded-lg px-6 py-3 shadow-lg transition-all hover:shadow-xl hover:scale-105"
                    >
                      <Sparkles className="h-4 w-4 mr-2" />
                      Try Grow Studio
                    </Button>
                  </div>
                ) : filteredCampaigns.filter((campaign) =>
                    campaign.name
                      .toLowerCase()
                      .includes(searchQuery.toLowerCase()),
                  ).length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-12 text-center">
                    <div className="rounded-full bg-secondary/80 p-4 mb-4">
                      <Info className="h-8 w-8 text-primary/60" />
                    </div>
                    <h3 className="text-xl font-semibold text-primary mb-2">
                      No Results Found
                    </h3>
                    <p className="text-primary/60 max-w-md">
                      No campaigns match your search query. Try adjusting your
                      search terms or browse all available campaigns.
                    </p>
                  </div>
                ) : (
                  filteredCampaigns
                    .filter((campaign) =>
                      campaign.name
                        .toLowerCase()
                        .includes(searchQuery.toLowerCase()),
                    )
                    .map((campaign) => {
                      const typeInfo = getCampaignTypeInfo(campaign.type);
                      return (
                        <Card
                          key={campaign._id}
                          className="cursor-pointer p-4 transition-colors hover:bg-secondary/50"
                          onClick={() => {
                            navigate({
                              search: { selectedCampaignId: campaign._id },
                              replace: true,
                            });
                          }}
                        >
                          <div className="flex items-center gap-3">
                            <img
                              className="h-8 w-8 rounded-full object-cover"
                              alt={campaign.app?.name ?? ""}
                              src={campaign.app.logo ?? ""}
                            />
                            <div className="flex-1">
                              <h3 className="text-lg font-semibold text-primary">
                                {campaign.name ?? ""}
                              </h3>
                              <p className="text-sm text-primary/60">
                                {campaign.app?.description ?? ""}
                              </p>
                              <div className="mt-2 flex gap-3">
                                {campaign.urls?.map((url) => (
                                  <a
                                    key={url.url}
                                    href={url.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-primary/60 hover:text-primary"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                    {url.title}
                                  </a>
                                ))}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-1 text-xs font-medium rounded-full ${
                                  campaign.type === "CiR"
                                    ? "bg-blue-500/10 text-blue-500"
                                    : campaign.type === "influencer"
                                      ? "bg-purple-500/10 text-purple-500"
                                      : "bg-green-500/10 text-green-500"
                                }`}
                              >
                                {typeInfo.label}
                              </span>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Info
                                    className="h-4 w-4 text-primary/60 hover:text-primary cursor-help"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                </TooltipTrigger>
                                <TooltipContent
                                  side="left"
                                  className="max-w-80 p-4"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {typeInfo.description}
                                </TooltipContent>
                              </Tooltip>
                            </div>
                          </div>
                        </Card>
                      );
                    })
                )}
              </div>
            </TooltipProvider>
          </div>
        ) : (
          <div>
            <PartnershipApplication
              selectedCampaign={selectedCampaign}
              clearPendingCampaignId={clearPendingCampaignId}
              eligibilityCheck={eligibilityCheck}
            />

            {creator && hasPartneredWithApp && (
              <FloatingChat
                creator={creator}
                campaignId={selectedCampaign._id}
                isChatOpen={isChatOpen}
                setIsChatOpen={setIsChatOpen}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
