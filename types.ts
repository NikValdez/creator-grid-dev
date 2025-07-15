import { Doc } from "~/convex/_generated/dataModel";

export type User = Doc<"users"> & {
  avatarUrl?: string;
  creator: Doc<"creators"> | null;
  creatorSocials: Partial<Doc<"creatorAuthTokens">> | undefined;
  creatorPartnerships: (Doc<"creatorContracts"> & {
    campaign: Doc<"campaigns">;
    app: Doc<"apps">;
  })[];
  appsList: Doc<"apps">[];
};
