/**
 * Video Approval System Helpers
 *
 * Utility functions for managing the multi-stage video approval workflow.
 * Supports AI, Team, and Brand review stages with flexible configuration.
 */

import { Doc } from "./_generated/dataModel";

// Type definitions for review stages
export type ReviewStage = "ai" | "team" | "brand";
export type VideoStatus = Doc<"contractVideos">["status"];
export type VideoVersionStatus = Doc<"creatorVideoVersion">["status"];

/**
 * Determines the first review stage based on campaign settings
 */
export function getFirstReviewStage(
  campaign: Doc<"campaigns">,
): ReviewStage | "none" {
  if (campaign.aiReviewRequired) return "ai";
  if (campaign.teamVideoReviewRequired) return "team";
  if (campaign.manualVideoReviewRequired) return "brand";
  return "none";
}

/**
 * Determines the next review stage after the current one
 * Returns "final" if no more stages remain
 */
export function getNextReviewStage(
  currentStage: ReviewStage,
  campaign: Doc<"campaigns">,
): ReviewStage | "final" {
  const stages: ReviewStage[] = [];

  if (campaign.aiReviewRequired) stages.push("ai");
  if (campaign.teamVideoReviewRequired) stages.push("team");
  if (campaign.manualVideoReviewRequired) stages.push("brand");

  const currentIndex = stages.indexOf(currentStage);
  if (currentIndex === -1) return "final";

  const nextStage = stages[currentIndex + 1];
  return nextStage || "final";
}

/**
 * Gets all enabled review stages for a campaign in order
 */
export function getEnabledReviewStages(
  campaign: Doc<"campaigns">,
): ReviewStage[] {
  const stages: ReviewStage[] = [];

  if (campaign.aiReviewRequired) stages.push("ai");
  if (campaign.teamVideoReviewRequired) stages.push("team");
  if (campaign.manualVideoReviewRequired) stages.push("brand");

  return stages;
}

/**
 * Checks if any review stages are required
 */
export function hasReviewStages(campaign: Doc<"campaigns">): boolean {
  return (
    campaign.aiReviewRequired === true ||
    campaign.teamVideoReviewRequired === true ||
    campaign.manualVideoReviewRequired === true
  );
}

/**
 * Gets the appropriate status string for a contract video
 */
export function getContractVideoStatus(
  stage: ReviewStage | "initial" | "final",
  action: "reviewing" | "approved" | "rejected",
): VideoStatus {
  if (stage === "final") {
    return action === "approved" ? "approved" : "rejected";
  }

  // Construct status like "ai_reviewing", "team_rejected", "brand_reviewing", etc.
  return `${stage}_${action}` as VideoStatus;
}

/**
 * Gets the appropriate status string for a video version (project)
 * Note: "initial" stage is no longer used - videos go directly to first review stage
 */
export function getVideoVersionStatus(
  stage: ReviewStage | "initial" | "final",
  action: "reviewing" | "approved" | "rejected",
): VideoVersionStatus {
  if (stage === "initial") {
    // This shouldn't be used anymore - draft goes directly to first review stage
    throw new Error(
      "Initial stage is deprecated. Use first review stage instead.",
    );
  }

  if (stage === "final") {
    if (action === "approved") return "approved";
    if (action === "rejected") return "rejected";
  }

  // For team stage, "approved" action means moving to brand_reviewing
  if (stage === "team" && action === "approved") {
    return "brand_reviewing";
  }

  // Construct status like "ai_reviewing", "team_rejected", "brand_reviewing"
  return `${stage}_${action}` as VideoVersionStatus;
}

/**
 * Determines if video projects are required for a campaign
 * This is the NEW logic that replaces checking manualVideoReviewRequired
 */
export function requiresVideoProjects(campaign: Doc<"campaigns">): boolean {
  // If allowCreatorsToPostDirectlyToSocials is explicitly true, no video projects needed
  // Otherwise (undefined or false), video projects are required
  return campaign.allowCreatorsToPostDirectlyToSocials !== true;
}

/**
 * Calculates what the next status should be after approval at current stage
 */
export function calculateNextStatusAfterApproval(
  currentStage: ReviewStage,
  campaign: Doc<"campaigns">,
  isVideoProject: boolean,
): VideoStatus | VideoVersionStatus {
  const nextStage = getNextReviewStage(currentStage, campaign);

  if (isVideoProject) {
    if (nextStage === "final") {
      return "approved" as VideoVersionStatus;
    }
    return getVideoVersionStatus(nextStage, "reviewing");
  } else {
    if (nextStage === "final") {
      return "approved" as VideoStatus;
    }
    return getContractVideoStatus(nextStage, "reviewing");
  }
}

/**
 * Calculates what the status should be after rejection at current stage
 */
export function calculateStatusAfterRejection(
  currentStage: ReviewStage,
  isVideoProject: boolean,
): VideoStatus | VideoVersionStatus {
  if (isVideoProject) {
    return `${currentStage}_rejected` as VideoVersionStatus;
  } else {
    // For contractVideos: ai_rejected and team_rejected exist, but brand_rejected doesn't
    if (currentStage === "brand") {
      return "rejected"; // Brand doesn't have a brand_rejected status
    }
    return `${currentStage}_rejected` as VideoStatus; // ai_rejected or team_rejected
  }
}

/**
 * Gets the current review stage from a status string
 * Returns null if status doesn't indicate a specific stage
 */
export function getCurrentStageFromStatus(
  status: VideoStatus | VideoVersionStatus | undefined,
): ReviewStage | null {
  if (!status) return null;
  if (status.includes("ai_")) return "ai";
  if (status.includes("team_")) return "team";
  if (status.includes("brand_")) return "brand";
  return null;
}

/**
 * Checks if a status represents a reviewing state
 */
export function isReviewingStatus(
  status: VideoStatus | VideoVersionStatus,
): boolean {
  return status?.includes("_reviewing") || false;
}

/**
 * Checks if a status represents an approved state at a stage
 */
export function isStageApprovedStatus(
  status: VideoStatus | VideoVersionStatus,
): boolean {
  return status?.includes("_approved") || false;
}

/**
 * Checks if a status represents a rejected state at a stage or needs review
 */
export function isStageRejectedStatus(
  status: VideoStatus | VideoVersionStatus,
): boolean {
  return (
    status?.includes("_rejected") ||
    status === "needs_review" ||
    false
  );
}

/**
 * Checks if a status represents a final state (fully approved or rejected)
 */
export function isFinalStatus(
  status: VideoStatus | VideoVersionStatus,
): boolean {
  return status === "approved" || status === "rejected";
}

/**
 * Gets a human-readable label for a status
 */
export function getStatusLabel(
  status: VideoStatus | VideoVersionStatus | undefined,
): string {
  if (!status) return "Unknown";

  const labels: Record<string, string> = {
    draft: "Draft",

    ai_reviewing: "AI Reviewing",
    ai_approved: "AI Approved",
    ai_rejected: "AI Rejected",

    team_reviewing: "Team Reviewing",
    team_rejected: "Needs Review",
    needs_review: "Needs Review",

    brand_reviewing: "Brand Reviewing",

    approved: "Approved",
    rejected: "Rejected",
  };

  return labels[status] || status;
}

/**
 * Gets the author type for a given review stage
 */
export function getAuthorTypeForStage(
  stage: ReviewStage,
): "ai" | "team" | "brand" {
  return stage; // They happen to match!
}

/**
 * Determines if a user can approve/reject at a given stage
 * This is a basic implementation - you may want to add more sophisticated permission checks
 */
export function canUserReviewAtStage(
  stage: ReviewStage,
  userRole: "creator" | "brand" | "team" | "ai",
): boolean {
  if (stage === "ai") return userRole === "ai";
  if (stage === "team") return userRole === "team";
  if (stage === "brand") return userRole === "brand";
  return false;
}

/**
 * Gets the list of statuses that should be shown for a given user role
 * Useful for filtering video lists in dashboards
 */
export function getRelevantStatusesForRole(
  role: "creator" | "brand" | "team",
): string[] {
  if (role === "brand") {
    return ["brand_reviewing", "approved", "rejected"];
  }

  if (role === "team") {
    return [
      "team_reviewing",
      "team_rejected",
      "needs_review",
      "brand_reviewing",
      "approved",
      "rejected",
    ];
  }

  // For creators, show all statuses
  return [
    "draft",
    "ai_reviewing",
    "ai_approved",
    "ai_rejected",
    "team_reviewing",
    "team_rejected",
    "needs_review",
    "brand_reviewing",
    "approved",
    "rejected",
  ];
}

/**
 * Validates a status transition
 * Returns true if the transition is valid, false otherwise
 */
export function isValidStatusTransition(
  fromStatus: VideoStatus | VideoVersionStatus,
  toStatus: VideoStatus | VideoVersionStatus,
  campaign: Doc<"campaigns">,
): boolean {
  // Allow any transition from draft
  if (fromStatus === "draft") return true;

  // Get enabled stages
  const enabledStages = getEnabledReviewStages(campaign);

  // Build valid transitions map
  const validTransitions: Record<string, string[]> = {
    pending_review: [],
  };

  // Add initial transitions (from pending_review if it exists)
  if (enabledStages.length > 0) {
    validTransitions.pending_review.push(`${enabledStages[0]}_reviewing`);
  } else {
    validTransitions.pending_review.push("approved");
  }

  // Add stage-to-stage transitions
  enabledStages.forEach((stage, index) => {
    const reviewing = `${stage}_reviewing`;
    const rejected = `${stage}_rejected`;

    // From reviewing, can go to next stage or rejected
    if (stage === "ai") {
      // AI can approve (move to next stage) or reject
      if (index < enabledStages.length - 1) {
        const nextStage = enabledStages[index + 1];
        validTransitions[reviewing] = [`${nextStage}_reviewing`, rejected];
      } else {
        validTransitions[reviewing] = ["approved", rejected];
      }
    } else if (stage === "team") {
      // Team approval moves to brand_reviewing, or reject
      validTransitions[reviewing] = ["brand_reviewing", rejected];
    } else if (stage === "brand") {
      // Brand can approve or reject (final decision)
      validTransitions[reviewing] = ["approved", rejected];
    }

    // From rejected, can only go to draft (upload new version)
    validTransitions[rejected] = ["draft"];
  });

  // From ai_approved, move to next stage
  if (enabledStages.includes("ai")) {
    const aiIndex = enabledStages.indexOf("ai");
    if (aiIndex < enabledStages.length - 1) {
      const nextStage = enabledStages[aiIndex + 1];
      validTransitions["ai_approved"] = [`${nextStage}_reviewing`];
    } else {
      validTransitions["ai_approved"] = ["approved"];
    }
  }

  // Check if transition is valid
  if (!fromStatus || !toStatus) return false;
  const allowedTransitions = validTransitions[fromStatus];
  return allowedTransitions ? allowedTransitions.includes(toStatus) : false;
}

/**
 * Migration helper: Maps old status values to new ones
 */
export function migrateOldStatus(oldStatus: string): string | null {
  const migrations: Record<string, string> = {
    needs_manual_review: "brand_reviewing",
    review: "brand_reviewing",
    submitted: "draft", // Old "submitted" should be treated as draft requiring resubmission
    team_approved: "brand_reviewing", // Old team_approved becomes brand_reviewing
    founder_reviewing: "brand_reviewing", // Migrate old founder_reviewing to brand_reviewing
  };

  return migrations[oldStatus] || null;
}

/**
 * Gets a color class for status badges (Tailwind CSS)
 */
export function getStatusColor(
  status: VideoStatus | VideoVersionStatus | undefined,
): string {
  if (!status) return "gray";
  if (isReviewingStatus(status)) return "blue";
  if (isStageApprovedStatus(status)) return "green";
  if (isStageRejectedStatus(status)) return "red";
  if (status === "approved") return "green";
  if (status === "rejected") return "red";
  if (status === "draft") return "gray";
  return "gray";
}

/**
 * Gets an icon name for a status (can be adapted to your icon library)
 */
export function getStatusIcon(
  status: VideoStatus | VideoVersionStatus,
): string {
  if (isReviewingStatus(status)) return "clock";
  if (isStageApprovedStatus(status) || status === "approved")
    return "check-circle";
  if (isStageRejectedStatus(status) || status === "rejected") return "x-circle";
  if (status === "draft") return "pencil";
  return "circle";
}

/**
 * Formats a campaign's review settings into a human-readable string
 */
export function formatReviewSettings(campaign: Doc<"campaigns">): string {
  const settings: string[] = [];

  if (campaign.aiReviewRequired) settings.push("AI Review");
  if (campaign.teamVideoReviewRequired) settings.push("Team Review");
  if (campaign.manualVideoReviewRequired) settings.push("Brand Review");

  if (settings.length === 0) return "No review required";

  const reviewFlow = settings.join(" → ");
  const projectRequired = requiresVideoProjects(campaign)
    ? "Video projects required"
    : "Direct posting allowed";

  return `${reviewFlow} | ${projectRequired}`;
}
