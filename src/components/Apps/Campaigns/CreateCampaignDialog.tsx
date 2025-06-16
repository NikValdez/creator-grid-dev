import { CreateCampaignData, CreateCampaignDialogProps } from "./types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Info, Loader2 } from "lucide-react";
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

export default function CreateCampaignDialog({
  open,
  onOpenChange,
  appId,
}: CreateCampaignDialogProps) {
  const [formData, setFormData] = useState<CreateCampaignData>({
    name: "",
    type: "CiR",
    isPublic: true,
  });
  const [endDateInput, setEndDateInput] = useState("");
  const { toast } = useToast();

  const { mutateAsync: createCampaign, isPending } = useMutation({
    mutationFn: useConvexMutation(api.campaigns.createUpdateCampaign),
  });

  const resetForm = () => {
    setFormData({
      name: "",
      type: "CiR",
      isPublic: true,
    });
    setEndDateInput("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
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
        appId,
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

      await createCampaign(campaignData);

      toast({
        title: "Campaign created!",
        description: `${formData.name} has been created successfully.`,
      });

      resetForm();
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create campaign. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create New Campaign</DialogTitle>
          <DialogDescription>
            Set up a new marketing campaign to work with creators and track
            performance.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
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
            <p className="text-xs text-muted-foreground">
              Choose a descriptive name that helps you identify this campaign
              easily.
            </p>
          </div>

          {/* Campaign Type */}
          <div className="space-y-3">
            <Label className="text-sm font-medium">Campaign Type *</Label>
            <Select
              value={formData.type}
              onValueChange={(value: "CiR" | "influencer") =>
                setFormData({ ...formData, type: value })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Select campaign type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CiR">Creator in Residence (CiR)</SelectItem>
                <SelectItem value="influencer">Influencer Campaign</SelectItem>
              </SelectContent>
            </Select>
            <div className="space-y-3 text-xs text-muted-foreground">
              <div className="p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-800">
                <p className="font-semibold text-blue-800 dark:text-blue-300 mb-2">
                  Creator in Residence (CiR):
                </p>
                <ul className="space-y-1 text-blue-700 dark:text-blue-400">
                  <li>
                    • Long-term partnership with creators who become brand
                    ambassadors
                  </li>
                  <li>
                    • <strong>No review process required</strong> - creators can
                    auto-track their posts using our platform
                  </li>
                  <li>
                    • Ideal for ongoing content creation and deeper brand
                    integration
                  </li>
                  <li>• Streamlined workflow for established partnerships</li>
                </ul>
              </div>

              <div className="p-3 bg-purple-50 dark:bg-purple-950/20 rounded-lg border border-purple-200 dark:border-purple-800">
                <p className="font-semibold text-purple-800 dark:text-purple-300 mb-2">
                  Influencer Campaign:
                </p>
                <ul className="space-y-1 text-purple-700 dark:text-purple-400">
                  <li>
                    • Short-term or one-off collaborations for specific
                    promotions
                  </li>
                  <li>
                    • <strong>Full approval process</strong> - creators upload
                    videos for feedback and review
                  </li>
                  <li>
                    • Built-in workflow for content approval before publishing
                  </li>
                  <li>
                    • Perfect for product launches and controlled messaging
                  </li>
                </ul>
              </div>
            </div>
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
            <p className="text-xs text-muted-foreground">
              Provide detailed guidelines for creators about content goals,
              style, requirements, and expectations. Use the template button for
              a comprehensive starting point.
            </p>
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
            <div className="space-y-1 text-xs text-muted-foreground">
              <p>
                <strong>Public:</strong> Can be discovered and applied to by all
                creators
              </p>
              <p>
                <strong>Private:</strong> Invitation-only and not visible to
                creators
              </p>
            </div>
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
            <p className="text-xs text-muted-foreground">
              Set an end date for your campaign. Leave empty for ongoing
              campaigns.
            </p>
          </div>

          {/* Budget Range */}
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium">
                Budget Range (Optional)
              </Label>
              <p className="text-xs text-muted-foreground">
                Set budget ranges to help creators understand your investment
                level. You can specify CPM (per 1,000 views) and/or flat fee
                ranges.
              </p>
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

              <div className="flex items-start space-x-2 p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
                <Info className="h-4 w-4 text-blue-500 mt-0.5 flex-shrink-0" />
                <div className="text-xs text-blue-700 dark:text-blue-300">
                  <p className="font-medium mb-1">CPM Example:</p>
                  <p>
                    A $2 CPM means you'll pay $2 for every 1,000 views. If their
                    video gets 50,000 views, you'd pay $100 ($2 × 50).
                  </p>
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

              <div className="flex items-start space-x-2 p-3 bg-green-50 dark:bg-green-950/20 rounded-lg">
                <Info className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
                <div className="text-xs text-green-700 dark:text-green-300">
                  <p className="font-medium mb-1">Flat Fee Example:</p>
                  <p>
                    A $500 flat fee means you'll pay $500 per video regardless
                    of views. Good for guaranteed compensation and budget
                    certainty.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 rounded-lg border border-amber-200 dark:border-amber-800">
              <p className="text-xs text-amber-800 dark:text-amber-300">
                <strong>Note:</strong> You can set both CPM and flat fee ranges,
                or just one type. This helps creators understand your budget
                flexibility and preferred payment structure.
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Campaign"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
