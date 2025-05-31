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
}

export interface VideoVersion {
  id: Id<"creatorVideoVersion">;
  status: "draft" | "review" | "approved" | "needs_revision";
  videoUrl: string | Id<"_storage">;
  duration?: number;
}

export interface VideoProject {
  projectId: Id<"creatorVideoProjects">;
  status: "draft" | "review" | "approved" | "needs_revision";
  title: string;
  versions: VideoVersion[];
  createdAt: number;
}
