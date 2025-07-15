import { Id } from "@cvx/_generated/dataModel";
import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * A user can be either a creator or an app founder.
 * An app founder can own and manage multiple apps.
 * The same user cannot be both a creator and an app founder.
 */

interface AccountState {
  campaignId?: Id<"campaigns">;
  creatorId?: Id<"creators">;
  appId?: Id<"apps">;
  pendingCampaignId?: Id<"campaigns">; // Temporary storage for campaign ID during auth flow
  setCreatorId: (id: Id<"creators"> | undefined) => void;
  setAppId: (id: Id<"apps"> | undefined) => void;
  setCampaignId: (
    campaignid: Id<"campaigns"> | undefined,
    creatorid: Id<"creators"> | undefined,
  ) => void;
  setPendingCampaignId: (id: Id<"campaigns"> | undefined) => void;
  clearPendingCampaignId: () => void;
  clearAccount: () => void;
}

export const useAccount = create<AccountState>()(
  persist(
    (set) => ({
      campaignId: undefined,
      creatorId: undefined,
      appId: undefined,
      pendingCampaignId: undefined,
      setCampaignId: (id, creatorid) =>
        set({ campaignId: id, creatorId: creatorid, appId: undefined }),
      setCreatorId: (id) => set({ creatorId: id, appId: undefined }),
      setAppId: (id) =>
        set({ appId: id, campaignId: undefined, creatorId: undefined }),
      setPendingCampaignId: (id) => set({ pendingCampaignId: id }),
      clearPendingCampaignId: () => set({ pendingCampaignId: undefined }),
      clearAccount: () =>
        set({
          campaignId: undefined,
          creatorId: undefined,
          appId: undefined,
          pendingCampaignId: undefined,
        }),
    }),
    {
      name: "account-storage",
      partialize: (state) => ({
        campaignId: state.campaignId,
        creatorId: state.creatorId,
        appId: state.appId,
        pendingCampaignId: state.pendingCampaignId,
      }),
    },
  ),
);
