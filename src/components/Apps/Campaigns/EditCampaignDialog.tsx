import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EditCampaignData, EditCampaignDialogProps } from "./types";
import { Loader2, Trash2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@cvx/_generated/api";
import { templateBrief } from "./constants";
import { useConvexMutation } from "@convex-dev/react-query";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useToast } from "@/components/ui/use-toast";

export default function EditCampaignDialog({
  open,
  onOpenChange,
  campaign,
}: EditCampaignDialogProps) {
  const [formData, setFormData] = useState<EditCampaignData>({
    campaignId: campaign._id,
    name: campaign.name,
    type: campaign.type,
    isPublic: campaign.isPublic,
    creatorBrief: campaign.creatorBrief || "",
    budgetCpmMin: campaign.budgetCpmMin,
    budgetCpmMax: campaign.budgetCpmMax,
    budgetFlatFeeMin: campaign.budgetFlatFeeMin,
    budgetFlatFeeMax: campaign.budgetFlatFeeMax,
  });
  const [endDateInput, setEndDateInput] = useState(
    campaign.endDate
      ? new Date(campaign.endDate).toISOString().split("T")[0]
      : "",
  );
  const [showEndCampaignDialog, setShowEndCampaignDialog] = useState(false);
  const { toast } = useToast();

  const { mutateAsync: updateCampaign, isPending: isUpdating } = useMutation({
    mutationFn: useConvexMutation(api.campaigns.createUpdateCampaign),
  });

  const { mutateAsync: endCampaign, isPending: isEnding } = useMutation({
    mutationFn: useConvexMutation(api.campaigns.endCampaign),
  });

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      toast({
        title: "Error",
        description: "Campaign name is required.",
        variant: "destructive",
      });
      return;
    }

    // Validate budget ranges if provided
    if (
      formData.budgetCpmMin !== undefined &&
      formData.budgetCpmMax !== undefined &&
      formData.budgetCpmMin > formData.budgetCpmMax
    ) {
      toast({
        title: "Error",
        description:
          "Minimum CPM budget cannot be higher than maximum CPM budget.",
        variant: "destructive",
      });
      return;
    }

    if (
      formData.budgetFlatFeeMin !== undefined &&
      formData.budgetFlatFeeMax !== undefined &&
      formData.budgetFlatFeeMin > formData.budgetFlatFeeMax
    ) {
      toast({
        title: "Error",
        description:
          "Minimum flat fee budget cannot be higher than maximum flat fee budget.",
        variant: "destructive",
      });
      return;
    }

    try {
      const campaignData = {
        campaignId: formData.campaignId,
        appId: campaign.appId,
        name: formData.name.trim(),
        type: formData.type,
        isPublic: formData.isPublic,
        creatorBrief: formData.creatorBrief?.trim() || undefined,
        endDate: endDateInput ? new Date(endDateInput).getTime() : undefined,
        budgetCpmMin: formData.budgetCpmMin,
        budgetCpmMax: formData.budgetCpmMax,
        budgetFlatFeeMin: formData.budgetFlatFeeMin,
        budgetFlatFeeMax: formData.budgetFlatFeeMax,
      };

      console.log(campaignData);

      await updateCampaign(campaignData);

      toast({
        title: "Campaign updated!",
        description: `${formData.name} has been updated successfully.`,
      });

      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update campaign. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleEndCampaign = async () => {
    try {
      await endCampaign({ campaignId: campaign._id });

      toast({
        title: "Campaign ended!",
        description: `${campaign.name} has been ended successfully.`,
      });

      setShowEndCampaignDialog(false);
      onOpenChange(false);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Failed to end campaign. Please try again.";
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Campaign</DialogTitle>
            <DialogDescription>
              Update your campaign details or end the campaign.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUpdate} className="space-y-6">
            {/* Campaign Name */}
            <div className="space-y-2">
              <Label htmlFor="name" className="text-sm font-medium">
                Campaign Name *
              </Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                placeholder="Enter campaign name"
                required
              />
            </div>

            {/* Campaign Type - Read only for existing campaigns */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">Campaign Type</Label>
              <Input
                value={
                  campaign.type === "CiR"
                    ? "Creator in Residence (CiR)"
                    : "Influencer Campaign"
                }
                disabled
                className="bg-muted"
              />
              <p className="text-xs text-muted-foreground">
                Campaign type cannot be changed after creation.
              </p>
            </div>

            {/* Creator Brief */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="creatorBrief" className="text-sm font-medium">
                  Creator Brief (Optional)
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setFormData({ ...formData, creatorBrief: templateBrief })
                  }
                  className="text-xs"
                >
                  Use Template
                </Button>
              </div>
              <Textarea
                id="creatorBrief"
                value={formData.creatorBrief || ""}
                onChange={(e) =>
                  setFormData({ ...formData, creatorBrief: e.target.value })
                }
                placeholder="Describe what you're looking for in creators and content..."
                className="min-h-[150px] font-mono text-sm"
                rows={8}
              />
            </div>

            {/* Public/Private Toggle */}
            <div className="space-y-3">
              <Label className="text-sm font-medium">Campaign Visibility</Label>
              <Select
                value={formData.isPublic ? "public" : "private"}
                onValueChange={(value: string) =>
                  setFormData({ ...formData, isPublic: value === "public" })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select visibility" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="public">Public</SelectItem>
                  <SelectItem value="private">Private</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* End Date */}
            <div className="space-y-2">
              <Label htmlFor="endDate" className="text-sm font-medium">
                End Date (Optional)
              </Label>
              <Input
                id="endDate"
                type="date"
                value={endDateInput}
                onChange={(e) => setEndDateInput(e.target.value)}
                min={new Date().toISOString().split("T")[0]}
              />
            </div>

            {/* Budget Range */}
            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">
                  Budget Range (Optional)
                </Label>
              </div>

              {/* CPM Budget */}
              <div className="space-y-3">
                <Label className="text-sm font-medium text-blue-700 dark:text-blue-300">
                  CPM Budget (Cost Per 1,000 Views)
                </Label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="budgetCpmMin" className="text-sm">
                      Minimum CPM ($)
                    </Label>
                    <Input
                      id="budgetCpmMin"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.budgetCpmMin || ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          budgetCpmMin: e.target.value
                            ? parseFloat(e.target.value)
                            : undefined,
                        })
                      }
                      placeholder="0.00"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="budgetCpmMax" className="text-sm">
                      Maximum CPM ($)
                    </Label>
                    <Input
                      id="budgetCpmMax"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.budgetCpmMax || ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          budgetCpmMax: e.target.value
                            ? parseFloat(e.target.value)
                            : undefined,
                        })
                      }
                      placeholder="0.00"
                    />
                  </div>
                </div>
              </div>

              {/* Flat Fee Budget */}
              <div className="space-y-3">
                <Label className="text-sm font-medium text-green-700 dark:text-green-300">
                  Flat Fee Budget (Per Video/Content)
                </Label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="budgetFlatFeeMin" className="text-sm">
                      Minimum Flat Fee ($)
                    </Label>
                    <Input
                      id="budgetFlatFeeMin"
                      type="number"
                      step="1"
                      min="0"
                      value={formData.budgetFlatFeeMin || ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          budgetFlatFeeMin: e.target.value
                            ? parseFloat(e.target.value)
                            : undefined,
                        })
                      }
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="budgetFlatFeeMax" className="text-sm">
                      Maximum Flat Fee ($)
                    </Label>
                    <Input
                      id="budgetFlatFeeMax"
                      type="number"
                      step="1"
                      min="0"
                      value={formData.budgetFlatFeeMax || ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          budgetFlatFeeMax: e.target.value
                            ? parseFloat(e.target.value)
                            : undefined,
                        })
                      }
                      placeholder="0"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-between pt-4">
              <Button
                type="button"
                variant="destructive"
                onClick={() => setShowEndCampaignDialog(true)}
                disabled={campaign.status === "ended"}
                className="flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                {campaign.status === "ended"
                  ? "Campaign Ended"
                  : "End Campaign"}
              </Button>

              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isUpdating}>
                  {isUpdating ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    "Update Campaign"
                  )}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showEndCampaignDialog}
        onOpenChange={setShowEndCampaignDialog}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>End Campaign</DialogTitle>
            <DialogDescription>
              Are you sure you want to end "{campaign.name}"? This action cannot
              be undone. All active contracts must be completed before ending a
              campaign.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3 pt-4">
            <Button
              variant="outline"
              onClick={() => setShowEndCampaignDialog(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleEndCampaign}
              disabled={isEnding}
            >
              {isEnding ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Ending...
                </>
              ) : (
                "End Campaign"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
