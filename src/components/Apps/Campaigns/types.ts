import { Id } from "@cvx/_generated/dataModel";

export interface CampaignsListProps {
  appId: Id<"apps">;
  selectedCampaignId?: string;
}

export interface CreatorCriterion {
  title: string;
  description: string;
  weight?: number;
}

export interface CreateCampaignData {
  name: string;
  type: "CiR" | "influencer" | "challenge";
  isPublic: boolean;
  applicationNotRequired?: boolean;
  // Video approval workflow settings
  allowCreatorsToPostDirectlyToSocials?: boolean;
  aiReviewRequired?: boolean;
  teamVideoReviewRequired?: boolean;
  manualVideoReviewRequired?: boolean;
  allowedChannels?: ("tiktok" | "youtube" | "youtube-shorts" | "instagram")[];
  validationRequirements?: string;
  creatorBrief?: string;
  creatorCriteria?: CreatorCriterion[];
  endDate?: number;
  budget?: number;
  budgetCpmMin?: number;
  budgetCpmMax?: number;
  budgetFlatFeeMin?: number;
  budgetFlatFeeMax?: number;
  predefinedCpm?: number;
  videos?: string[];
  urls?: Array<{
    url: string;
    title: string;
  }>;
  inspirationVideos?: string[];
  problemsSolved?: string;
  customerTestimonials?: Array<{
    testimonial: string;
    customerName: string;
  }>;
  eligibleCountries?: string[];
}

export interface EditCampaignData extends CreateCampaignData {
  campaignId: Id<"campaigns">;
}

export interface Campaign {
  _id: Id<"campaigns">;
  _creationTime: number;
  appId: Id<"apps">;
  name: string;
  type: "CiR" | "influencer" | "challenge";
  isPublic: boolean;
  applicationNotRequired?: boolean;
  // Video approval workflow settings
  allowCreatorsToPostDirectlyToSocials?: boolean;
  aiReviewRequired?: boolean;
  teamVideoReviewRequired?: boolean;
  manualVideoReviewRequired?: boolean;
  allowedChannels?: (
    | "tiktok"
    | "youtube"
    | "youtube-shorts"
    | "instagram"
    | "x"
  )[];
  validationRequirements?: string;
  status: "active" | "ended";
  endDate?: number;
  creatorBrief?: string;
  creatorCriteria?: CreatorCriterion[];
  prizePool?: number;
  budgetCpmMin?: number;
  budgetCpmMax?: number;
  budgetFlatFeeMin?: number;
  budgetFlatFeeMax?: number;
  predefinedCpm?: number;
  videos?: string[];
  urls?: Array<{
    url: string;
    title: string;
  }>;
  inspirationVideos?: string[];
  additionalInfo?: Array<{
    title: string;
    description: string;
    type: "usps" | "testimonial";
  }>;
  creatorContracts: { _id: Id<"creatorContracts"> }[];
  eligibleCountries?: string[];
  // Stats for CreatorGrid team
  enrolledCreatorsCount?: number;
  submittedCreatorsCount?: number | null;
  approvedCreatorsCount?: number;
}

export interface CreateCampaignDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appId: Id<"apps">;
  campaignToDuplicate?: Campaign | null;
}

export interface EditCampaignDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campaign: Campaign;
}
