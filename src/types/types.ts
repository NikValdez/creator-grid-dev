import { Doc, Id } from "@cvx/_generated/dataModel";

export interface Comment {
  _id: Id<"creatorVideoComments">;
  author: Doc<"users"> | Id<"users">;
  message: string;
  timestampRange: {
    start: number;
    end?: number;
  };
  replyTo?: Id<"creatorVideoComments">;
  replies?: Comment[];
  _creationTime: number;
  attachments?: Array<{
    storageId: Id<"_storage">;
    name: string;
    type: string; // MIME type
    size: number;
  }>;
  drawing?: string; // SVG string for drawings
}

export interface VideoVersion {
  id: Id<"creatorVideoVersion">;
  status:
    | "draft"
    | "ai_reviewing"
    | "ai_approved"
    | "ai_rejected"
    | "team_reviewing"
    | "team_rejected"
    | "needs_review"
    | "brand_reviewing"
    | "approved"
    | "rejected"
    | "review"
    | "needs_revision";
  videoUrl: string | Id<"_storage">;
  duration?: number;
}

export interface PlannedPlatform {
  platform: "youtube" | "tiktok" | "instagram" | "youtube-shorts";
  handle: string;
}

export interface ConnectedAccount {
  platform: "youtube" | "tiktok" | "instagram";
  handle: string;
  followerCount?: number;
}

export interface VideoProject {
  projectId: Id<"creatorVideoProjects">;
  contractId: Id<"creatorContracts">;
  contractVideoId?: Id<"contractVideos">;
  status: VideoVersion["status"]; // Use the same status as VideoVersion
  title: string;
  versions: VideoVersion[];
  createdAt: number;
  plannedPlatforms?: PlannedPlatform[];
}
