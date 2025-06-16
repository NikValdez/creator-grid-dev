import { Id } from "@cvx/_generated/dataModel";

export interface CampaignsListProps {
  appId: Id<"apps">;
  selectedCampaignId?: string;
}

export interface CreateCampaignData {
  name: string;
  type: "CiR" | "influencer";
  isPublic: boolean;
  creatorBrief?: string;
  endDate?: number;
  budgetCpmMin?: number;
  budgetCpmMax?: number;
  budgetFlatFeeMin?: number;
  budgetFlatFeeMax?: number;
}

export interface EditCampaignData extends CreateCampaignData {
  campaignId: Id<"campaigns">;
}

export interface Campaign {
  _id: Id<"campaigns">;
  _creationTime: number;
  appId: Id<"apps">;
  name: string;
  type: "CiR" | "influencer";
  isPublic: boolean;
  status: "active" | "ended";
  endDate?: number;
  creatorBrief?: string;
  budgetCpmMin?: number;
  budgetCpmMax?: number;
  budgetFlatFeeMin?: number;
  budgetFlatFeeMax?: number;
  creatorContracts: { _id: Id<"creatorContracts"> }[];
}

export interface CreateCampaignDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appId: Id<"apps">;
}

export interface EditCampaignDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campaign: Campaign;
}
