import { ArrowLeft, Loader2, Mail, Plus, Send, Settings } from "lucide-react";
import { Campaign, CampaignsListProps } from "./types";
import { DEMO_IDS, generateDemoCampaign } from "@/mock/demo";
import { usePaginatedQuery, useQuery } from "convex/react";

import AppDashboard from "../AppDashboard";
import { Button } from "@/components/ui/button";
import CreateCampaignDialog from "./CreateCampaignDialog";
import EditCampaignDialog from "./EditCampaignDialog";
import { Id } from "@cvx/_generated/dataModel";
import { InviteCreatorDialog } from "../InviteCreatorDialog";
import StatusBadge from "../../Generic/StatusBadge";
import { TEAM_USER_IDS } from "@/constants/userIds";
import { api } from "@cvx/_generated/api";
import { formatDate } from "@/utils/format";
import { useAccount } from "@/state/useAccount";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useToast } from "@/components/ui/use-toast";

export default function CampaignsList({
  appId,
  selectedCampaignId,
}: CampaignsListProps) {
  const navigate = useNavigate();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const { toast } = useToast();
  const { demoModeEnabled, demoAppName } = useAccount();
  const [showInviteCreatorDialog, setShowInviteCreatorDialog] = useState(false);

  // Get current user to check if they're a CreatorGrid team member
  const user = useQuery(api.app.getCurrentUser, {});
  const isCreatorGridTeam = user ? TEAM_USER_IDS.includes(user._id) : false;

  // Check if we're in demo mode (founder demo only)
  const isDemo =
    demoModeEnabled &&
    (appId as unknown as string) === (DEMO_IDS.appId as unknown as string);

  const {
    results: campaigns,
    status: campaignsStatus,
    loadMore: loadMoreCampaigns,
    isLoading: isLoadingCampaigns,
  } = usePaginatedQuery(
    api.campaigns.getCampaigns,
    !isDemo ? { appId } : "skip",
    { initialNumItems: 10 },
  );

  // Use demo data when in demo mode
  const effectiveCampaigns = isDemo
    ? [generateDemoCampaign(demoAppName)]
    : campaigns;
  const effectiveIsLoading = isDemo ? false : isLoadingCampaigns;
  const effectiveStatus = isDemo ? "Exhausted" : campaignsStatus;

  const handleCreateCampaign = () => {
    if (isDemo) {
      toast({
        title: "Demo Mode",
        description: "Campaign creation is not available in demo mode",
        variant: "destructive",
      });
      return;
    }
    setShowCreateDialog(true);
  };

  const handleCampaignClick = (campaignId: Id<"campaigns">) => {
    navigate({
      to: "/dashboard",
      search: { campaignId },
    });
  };

  const handleBackToCampaigns = () => {
    navigate({
      to: "/dashboard",
      search: {},
    });
  };

  const handleEditCampaign = (e: React.MouseEvent, campaign: Campaign) => {
    e.stopPropagation(); // Prevent the row click from firing
    if (isDemo) {
      toast({
        title: "Demo Mode",
        description: "Campaign editing is not available in demo mode",
        variant: "destructive",
      });
      return;
    }
    setEditingCampaign(campaign);
    setShowEditDialog(true);
  };

  const handleShareApplication = async () => {
    const url = `${window.location.origin}/campaigns?campaignId=${selectedCampaignId}`;
    await navigator.clipboard.writeText(url);
    toast({
      title: "Application Link Copied",
      description: "The application link has been copied to your clipboard",
    });
  };

  // Show AppDashboard if a campaign is selected
  if (selectedCampaignId) {
    const selectedCampaign = effectiveCampaigns?.find(
      (c) => c._id === selectedCampaignId,
    );

    return (
      <div className="flex h-full w-full bg-secondary px-6  py-8 dark:bg-black">
        <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
          <div className="flex items-center justify-between px-5">
            <div className="flex items-center gap-4">
              <Button
                variant="outline"
                onClick={handleBackToCampaigns}
                className="flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Campaigns
              </Button>
              <div>
                <h1 className="text-2xl font-bold text-primary">
                  {selectedCampaign?.name || "Campaign"}
                </h1>
              </div>
            </div>

            <InviteCreatorDialog
              open={showInviteCreatorDialog}
              onOpenChange={setShowInviteCreatorDialog}
              campaignId={selectedCampaignId as Id<"campaigns">}
              maxEndDate={selectedCampaign?.endDate}
            />
            <div className="flex items-center gap-4">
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
          </div>
          <div className="flex-1">
            <AppDashboard campaignId={selectedCampaignId as Id<"campaigns">} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full bg-secondary px-6 py-8 dark:bg-black">
      <div className="z-10 mx-auto flex h-full w-full max-w-screen-xl flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-primary">Campaigns</h1>
            <p className="text-sm text-primary/60">
              Manage your marketing campaigns and creator partnerships
            </p>
          </div>
          <Button onClick={handleCreateCampaign}>
            <Plus className="w-4 h-4 mr-2" />
            Create Campaign
          </Button>
        </div>

        <CreateCampaignDialog
          open={showCreateDialog}
          onOpenChange={setShowCreateDialog}
          appId={appId}
        />

        {editingCampaign && (
          <EditCampaignDialog
            open={showEditDialog}
            onOpenChange={(open) => {
              setShowEditDialog(open);
              if (!open) {
                // Clear the editing campaign when dialog closes to ensure fresh state
                setEditingCampaign(null);
              }
            }}
            campaign={editingCampaign}
          />
        )}

        <div className="rounded-lg border border-border bg-card">
          <div className="overflow-x-auto">
            {effectiveIsLoading ? (
              <div className="flex flex-col items-center justify-center py-12">
                <Loader2 className="animate-spin mx-auto" />
              </div>
            ) : !effectiveCampaigns || effectiveCampaigns.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12">
                <p className="mb-4 text-lg text-primary/60">
                  No campaigns found
                </p>
                <p className="text-sm text-primary/60 mb-6">
                  Create your first campaign to start working with creators
                </p>
                <Button onClick={handleCreateCampaign}>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Your First Campaign
                </Button>
              </div>
            ) : (
              <table className="w-full">
                <thead className="border-b border-border bg-secondary">
                  <tr>
                    <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                      Campaign Name
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                      Type
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                      Visibility
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                      {isCreatorGridTeam ? "Creator Stats" : "Active Creators"}
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                      End Date
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                      Created
                    </th>
                    <th className="px-6 py-3 text-left text-sm font-medium text-primary/60">
                      Settings
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {effectiveCampaigns.map((campaign) => (
                    <tr
                      key={campaign._id}
                      className="cursor-pointer hover:bg-secondary/50"
                      onClick={() => handleCampaignClick(campaign._id)}
                    >
                      <td className="px-6 py-4 text-sm text-primary hover:underline font-medium">
                        {campaign.name}
                      </td>
                      <td className="px-6 py-4 text-sm text-primary">
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full ${
                            campaign.type === "CiR"
                              ? "bg-blue-500/10 text-blue-500"
                              : campaign.type === "influencer"
                                ? "bg-purple-500/10 text-purple-500"
                                : "bg-green-500/10 text-green-500"
                          }`}
                        >
                          {campaign.type === "CiR"
                            ? "Creator in Residence"
                            : campaign.type === "influencer"
                              ? "Influencer"
                              : "Challenge"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <StatusBadge status={campaign.status} />
                      </td>
                      <td className="px-6 py-4 text-sm text-primary">
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full ${
                            campaign.isPublic
                              ? "bg-green-500/10 text-green-500"
                              : "bg-gray-500/10 text-gray-500"
                          }`}
                        >
                          {(() => {
                            if (!campaign.isPublic) {
                              return "Private";
                            }

                            if (campaign.applicationNotRequired) {
                              return "Public (Open to All)";
                            }

                            return "Public - Application Only";
                          })()}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-primary">
                        {isCreatorGridTeam ? (
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-primary/60">
                                Enrolled:
                              </span>
                              <span className="font-medium">
                                {campaign.enrolledCreatorsCount || 0}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-primary/60">
                                Submitted:
                              </span>
                              {campaign.manualVideoReviewRequired ? (
                                <span className="font-medium">
                                  {campaign.submittedCreatorsCount || 0}
                                </span>
                              ) : (
                                <span className="font-medium text-primary/40">
                                  N/A
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-primary/60">
                                Approved:
                              </span>
                              <span className="font-medium">
                                {campaign.approvedCreatorsCount || 0}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="text-center">
                            {campaign.creatorContracts?.filter(
                              (contract) => contract.status === "active",
                            ).length || 0}
                          </div>
                        )}
                      </td>

                      <td className="px-6 py-4 text-sm text-primary">
                        {campaign.endDate ? (
                          formatDate(new Date(campaign.endDate).toISOString())
                        ) : (
                          <span className="text-primary/60">No end date</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-primary">
                        {formatDate(
                          new Date(campaign._creationTime).toISOString(),
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-primary">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => handleEditCampaign(e, campaign)}
                          className="hover:bg-secondary"
                        >
                          <Settings className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {effectiveCampaigns &&
            effectiveCampaigns.length > 0 &&
            effectiveStatus === "CanLoadMore" && (
              <div className="flex justify-center p-4 border-t border-border">
                <Button variant="outline" onClick={() => loadMoreCampaigns(10)}>
                  Load More
                </Button>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
