import { Doc, Id } from "~/convex/_generated/dataModel";

export type User = Doc<"users"> & {
  avatarUrl?: string;
  creator: Doc<"creators"> | null;
  creatorSocials: {
    instagram?: Array<{
      handle: string;
      isPublic: boolean;
      followerCount?: number;
      postCount?: number;
      trackAutomatically?: Id<"creatorContracts">[] | undefined;
    }>;
    tiktok?: Array<{
      handle: string;
      isPublic: boolean;
      followerCount?: number;
      postCount?: number;
      trackAutomatically?: Id<"creatorContracts">[] | undefined;
    }>;
    youtube?: Array<{
      handle: string;
      isPublic: boolean;
      followerCount?: number;
      postCount?: number;
      trackAutomatically?: Id<"creatorContracts">[] | undefined;
    }>;
  };
  creatorPartnerships: (Doc<"creatorContracts"> & {
    campaign: Doc<"campaigns">;
    app: Doc<"apps">;
  })[];
  appsList: Doc<"apps">[];
};
