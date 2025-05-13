import { Id } from "@cvx/_generated/dataModel";
import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * A user can be either a creator or an app founder.
 * An app founder can own and manage multiple apps.
 * The same user cannot be both a creator and an app founder.
 */

interface AccountState {
  creatorId?: Id<"creators">;
  appId?: Id<"apps">;
  setCreatorId: (id: Id<"creators"> | undefined) => void;
  setAppId: (id: Id<"apps"> | undefined) => void;
}

export const useAccount = create<AccountState>()(
  persist(
    (set) => ({
      creatorId: undefined,
      appId: undefined,
      setCreatorId: (id) => set({ creatorId: id, appId: undefined }),
      setAppId: (id) => set({ appId: id, creatorId: undefined }),
    }),
    {
      name: "account-storage",
      partialize: (state) => ({
        creatorId: state.creatorId,
        appId: state.appId,
      }),
    },
  ),
);
