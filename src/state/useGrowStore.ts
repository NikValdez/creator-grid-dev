import { create } from "zustand";
import { devtools } from "zustand/middleware";

interface SocialAccount {
  id: string;
  platform: "instagram" | "youtube" | "tiktok";
  handle: string;
  followers: number;
  posts: number;
}

interface Hook {
  id: string;
  text: string;
  category: string;
  reasoning: string;
  potentialPaths?: string[];
  isLiked?: boolean;
  sources?: Array<{
    id: number;
    title: string;
    url: string;
    snippet: string;
  }>;
}

interface CreatorProfile {
  _id: any; // Use any to match the Id<"exp__creatorProfile"> type from convex
  handle: string;
  platform: string;
  name: string;
  bio: string;
  followers: number;
  videos: number;
  image?: string;
  contentNiche?: string[];
  topContentTopics?: string[];
  contentStyle?: string;
  audienceAnalysis?: string;
}

interface CachedHooks {
  hooks: Hook[];
  createdAt: number;
  accountId: string;
}

interface CachedProfile {
  profile: CreatorProfile;
  createdAt: number;
  accountId: string;
}

interface GrowState {
  // Social accounts
  socialAccounts: SocialAccount[];
  selectedAccount: string;
  hasConnectedAccounts: boolean;

  // Hook generation cache
  cachedHooks: Record<string, CachedHooks>; // key is accountId

  // Profile analysis cache
  cachedProfiles: Record<string, CachedProfile>; // key is accountId

  // Actions
  setSocialAccounts: (accounts: SocialAccount[]) => void;
  setSelectedAccount: (accountId: string) => void;
  setCachedHooks: (accountId: string, hooks: Hook[]) => void;
  getCachedHooks: (accountId: string) => Hook[] | null;
  clearCachedHooks: (accountId: string) => void;
  setCachedProfile: (accountId: string, profile: CreatorProfile) => void;
  getCachedProfile: (accountId: string) => CreatorProfile | null;
  clearCachedProfile: (accountId: string) => void;
  getSelectedAccountData: () => SocialAccount | undefined;
  resetStore: () => void;
}

const initialState = {
  socialAccounts: [],
  selectedAccount: "",
  hasConnectedAccounts: false,
  cachedHooks: {},
  cachedProfiles: {},
};

const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours in milliseconds

export const useGrowStore = create<GrowState>()(
  devtools(
    (set, get) => ({
      ...initialState,

      getSelectedAccountData: () => {
        const state = get();
        if (!state || !state.socialAccounts) return undefined;
        const { socialAccounts, selectedAccount } = state;
        return socialAccounts.find((acc) => acc.id === selectedAccount);
      },

      // Actions
      setSocialAccounts: (accounts) => {
        set(
          (state) => {
            const hasConnectedAccounts = accounts.length > 0;
            let selectedAccount = state.selectedAccount;

            // Auto-select first account if none is selected and accounts are available
            if (hasConnectedAccounts && !selectedAccount) {
              selectedAccount = accounts[0].id;
            }

            // Reset selected account if it no longer exists in the new accounts
            if (
              selectedAccount &&
              !accounts.find((acc) => acc.id === selectedAccount)
            ) {
              selectedAccount = hasConnectedAccounts ? accounts[0].id : "";
            }

            return {
              socialAccounts: accounts,
              hasConnectedAccounts,
              selectedAccount,
            };
          },
          false,
          "setSocialAccounts",
        );
      },

      setSelectedAccount: (accountId) => {
        set({ selectedAccount: accountId }, false, "setSelectedAccount");
      },

      setCachedHooks: (accountId, hooks) => {
        const cached = {
          hooks,
          createdAt: Date.now(),
          accountId,
        };

        // Save to localStorage
        try {
          localStorage.setItem(
            `grow-hooks-${accountId}`,
            JSON.stringify(cached),
          );
        } catch (error) {
          console.warn("Failed to save hooks to localStorage:", error);
        }

        set(
          (state) => ({
            cachedHooks: {
              ...state.cachedHooks,
              [accountId]: cached,
            },
          }),
          false,
          "setCachedHooks",
        );
      },

      getCachedHooks: (accountId) => {
        // Try to get from current state first
        const stateCached = get().cachedHooks[accountId];
        if (stateCached) {
          const isValid = Date.now() - stateCached.createdAt < CACHE_DURATION;
          if (isValid) return stateCached.hooks;
        }

        // Try to get from localStorage
        try {
          const stored = localStorage.getItem(`grow-hooks-${accountId}`);
          if (stored) {
            const cached = JSON.parse(stored);
            const isValid = Date.now() - cached.createdAt < CACHE_DURATION;
            if (isValid) {
              // Update state with cached data
              set(
                (state) => ({
                  cachedHooks: {
                    ...state.cachedHooks,
                    [accountId]: cached,
                  },
                }),
                false,
                "loadCachedHooks",
              );
              return cached.hooks;
            } else {
              // Remove expired cache
              localStorage.removeItem(`grow-hooks-${accountId}`);
            }
          }
        } catch (error) {
          console.warn("Failed to load hooks from localStorage:", error);
        }

        return null;
      },

      clearCachedHooks: (accountId) => {
        // Remove from localStorage
        try {
          localStorage.removeItem(`grow-hooks-${accountId}`);
        } catch (error) {
          console.warn("Failed to remove hooks from localStorage:", error);
        }

        set(
          (state) => {
            const { [accountId]: _, ...newCachedHooks } = state.cachedHooks;
            return { cachedHooks: newCachedHooks };
          },
          false,
          "clearCachedHooks",
        );
      },

      setCachedProfile: (accountId, profile) => {
        const cached = {
          profile,
          createdAt: Date.now(),
          accountId,
        };

        // Save to localStorage
        try {
          localStorage.setItem(
            `grow-profile-${accountId}`,
            JSON.stringify(cached),
          );
        } catch (error) {
          console.warn("Failed to save profile to localStorage:", error);
        }

        set(
          (state) => ({
            cachedProfiles: {
              ...state.cachedProfiles,
              [accountId]: cached,
            },
          }),
          false,
          "setCachedProfile",
        );
      },

      getCachedProfile: (accountId) => {
        // Try to get from current state first
        const stateCached = get().cachedProfiles[accountId];
        if (stateCached) {
          const isValid = Date.now() - stateCached.createdAt < CACHE_DURATION;
          if (isValid) return stateCached.profile;
        }

        // Try to get from localStorage
        try {
          const stored = localStorage.getItem(`grow-profile-${accountId}`);
          if (stored) {
            const cached = JSON.parse(stored);
            const isValid = Date.now() - cached.createdAt < CACHE_DURATION;
            if (isValid) {
              // Update state with cached data
              set(
                (state) => ({
                  cachedProfiles: {
                    ...state.cachedProfiles,
                    [accountId]: cached,
                  },
                }),
                false,
                "loadCachedProfile",
              );
              return cached.profile;
            } else {
              // Remove expired cache
              localStorage.removeItem(`grow-profile-${accountId}`);
            }
          }
        } catch (error) {
          console.warn("Failed to load profile from localStorage:", error);
        }

        return null;
      },

      clearCachedProfile: (accountId) => {
        // Remove from localStorage
        try {
          localStorage.removeItem(`grow-profile-${accountId}`);
        } catch (error) {
          console.warn("Failed to remove profile from localStorage:", error);
        }

        set(
          (state) => {
            const { [accountId]: _, ...newCachedProfiles } =
              state.cachedProfiles;
            return { cachedProfiles: newCachedProfiles };
          },
          false,
          "clearCachedProfile",
        );
      },

      resetStore: () => {
        set(initialState, false, "resetStore");
      },
    }),
    {
      name: "grow-store-devtools", // Name for devtools
    },
  ),
);
