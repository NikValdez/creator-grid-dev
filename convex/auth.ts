import { ResendOTP, ResendOTPPasswordReset } from "./otp/ResendOTP";

import { Doc } from "./_generated/dataModel";
import Google from "@auth/core/providers/google";
import { Password } from "@convex-dev/auth/providers/Password";
import { Resend } from "resend";
import TikTok from "@auth/core/providers/tiktok";
import { convexAuth } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    Password({ verify: ResendOTP, reset: ResendOTPPasswordReset }),
    ResendOTP,
    Google,
    TikTok({
      clientId: process.env.AUTH_TIKTOK_ID,
      clientSecret: process.env.AUTH_TIKTOK_SECRET,

      authorization: {
        url: "https://www.tiktok.com/v2/auth/authorize",
        params: {
          client_key: process.env.AUTH_TIKTOK_ID,
          scope: "user.info.profile,user.info.stats,video.list",
        },
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      profile(profile: any, tokens) {
        const userData = profile.data.user;
        return {
          id: userData.open_id,
          name: userData.display_name,
          email: userData.username,
          image: userData.avatar_url,
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token,
        };
      },
    }),
    {
      id: "youtube",
      name: "YouTube",
      type: "oauth",
      issuer: "https://accounts.google.com",
      authorization: {
        url: "https://accounts.google.com/o/oauth2/v2/auth",
        params: {
          scope: "https://www.googleapis.com/auth/youtube.readonly",
          access_type: "offline",
          response_type: "code",
          prompt: "consent",
          include_granted_scopes: true,
        },
      },
      token: {
        url: "https://oauth2.googleapis.com/token",
        params: {
          grant_type: "authorization_code",
        },
      },
      checks: ["pkce", "state"],
      client: {
        token_endpoint_auth_method: "client_secret_post",
      },
      userinfo: {
        url: "https://www.googleapis.com/youtube/v3/channels",
        params: {
          part: "snippet",
          mine: true,
        },
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      profile(profile: any, tokens: any) {
        console.log("yt profile", profile, tokens);
        const channel = profile.items?.[0];
        return {
          id: channel?.id,
          name: channel?.snippet?.title,
          email: channel?.snippet?.customUrl,
          image: channel?.snippet?.thumbnails?.default?.url,
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token,
        };
      },
      style: {
        bg: "#FF0000",
        text: "#fff",
      },
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    },
    {
      id: "instagram",
      name: "Instagram",
      type: "oauth",
      authorization: {
        url: "https://www.instagram.com/oauth/authorize",
        params: {
          scope: "instagram_business_basic instagram_business_manage_insights",
          enable_fb_login: "0",
          force_authentication: "1",
          response_type: "code",
        },
      },
      token: {
        url: "https://api.instagram.com/oauth/access_token",
        async conform(response: Response) {
          const originalData = await response.json();

          // Add required token_type and other missing fields
          const conformedData = {
            ...originalData,
            token_type: "bearer",
            scope:
              "instagram_business_basic instagram_business_manage_insights",
          };

          // Create a new response with the modified data
          return new Response(JSON.stringify(conformedData), {
            headers: response.headers,
            status: response.status,
            statusText: response.statusText,
          });
        },
      },
      userinfo:
        "https://graph.instagram.com/me?fields=id,username,account_type,name,profile_picture_url",
      client: {
        token_endpoint_auth_method: "client_secret_post",
      },
      profile(profile, tokens) {
        console.log(profile, tokens);
        return {
          id: profile.id,
          name: profile.name,
          email: profile.username,
          image: profile.profile_picture_url,
          accessToken: tokens.access_token,
        };
      },
      style: {
        bg: "#fff",
        text: "#000",
      },
      clientId: process.env.AUTH_INSTAGRAM_ID,
      clientSecret: process.env.AUTH_INSTAGRAM_SECRET,
    },
  ],
  callbacks: {
    async createOrUpdateUser(ctx, args) {
      if (
        args.existingSessionId &&
        (args.provider.id === "tiktok" ||
          args.provider.id === "instagram" ||
          args.provider.id === "youtube")
      ) {
        console.log("Creating or updating user args", args);
        const session: Doc<"authSessions"> | undefined | null =
          await ctx.db.get(args.existingSessionId);
        if (session) {
          const user: Doc<"users"> | undefined | null = await ctx.db.get(
            session.userId,
          );
          if (user) {
            const creator = await ctx.db
              .query("creators")
              // @ts-expect-error - this is a bug in the type system
              .withIndex("by_user", (q) => q.eq("userId", user._id))
              .first();

            const creatorAuthTokens = await ctx.db
              .query("creatorAuthTokens")
              // @ts-expect-error - this is a bug in the type system
              .withIndex("by_creator", (q) => q.eq("creatorId", creator?._id))
              .first();

            if (creator) {
              if (args.provider.id === "tiktok") {
                if (!args.profile.refreshToken || !args.profile.accessToken) {
                  throw new Error("No refresh token or access token");
                }

                if (creatorAuthTokens) {
                  const existingTokenIndex = (
                    creatorAuthTokens.tiktok ?? []
                  ).findIndex(
                    (token: { handle: string }) =>
                      token.handle === args.profile.email,
                  );

                  await ctx.db.patch(creatorAuthTokens._id, {
                    tiktok:
                      existingTokenIndex >= 0
                        ? creatorAuthTokens.tiktok.map(
                            (token: { handle: string }, i: number) =>
                              i === existingTokenIndex
                                ? {
                                    ...token,
                                    accessToken: args.profile.accessToken,
                                    refreshToken: args.profile.refreshToken,
                                  }
                                : token,
                          )
                        : [
                            ...(creatorAuthTokens.tiktok ?? []),
                            {
                              handle: args.profile.email,
                              accessToken: args.profile.accessToken,
                              refreshToken: args.profile.refreshToken,
                              isPublic: true,
                            },
                          ],
                  });
                } else {
                  await ctx.db.insert("creatorAuthTokens", {
                    creatorId: creator._id,
                    tiktok: [
                      {
                        handle: args.profile.email,
                        accessToken: args.profile.accessToken,
                        refreshToken: args.profile.refreshToken,
                        isPublic: true,
                      },
                    ],
                  });
                }
              } else if (args.provider.id === "instagram") {
                if (!args.profile.accessToken) {
                  throw new Error("No access token");
                }
                console.log("Saving instagram access token");
                await ctx.scheduler.runAfter(
                  0,
                  internal.socials.saveInstagramAccessToken,
                  {
                    creatorId: creator._id,
                    handle: args.profile.email as string,
                    shortLivedAccessToken: args.profile.accessToken as string,
                  },
                );
              } else if (args.provider.id === "youtube") {
                if (!args.profile.refreshToken || !args.profile.accessToken) {
                  throw new Error("No refresh token or access token");
                }

                if (creatorAuthTokens) {
                  const existingTokenIndex = (
                    creatorAuthTokens.youtube ?? []
                  ).findIndex(
                    (token: { handle: string }) =>
                      token.handle === args.profile.name,
                  );

                  await ctx.db.patch(creatorAuthTokens._id, {
                    youtube:
                      existingTokenIndex >= 0
                        ? creatorAuthTokens.youtube.map(
                            (token: { handle: string }, i: number) =>
                              i === existingTokenIndex
                                ? {
                                    ...token,
                                    accessToken: args.profile.accessToken,
                                    refreshToken: args.profile.refreshToken,
                                  }
                                : token,
                          )
                        : [
                            ...(creatorAuthTokens.youtube ?? []),
                            {
                              handle: args.profile.name,
                              accessToken: args.profile.accessToken,
                              refreshToken: args.profile.refreshToken,
                              isPublic: true,
                            },
                          ],
                  });
                } else {
                  await ctx.db.insert("creatorAuthTokens", {
                    creatorId: creator._id,
                    youtube: [
                      {
                        handle: args.profile.name,
                        accessToken: args.profile.accessToken,
                        refreshToken: args.profile.refreshToken,
                        isPublic: true,
                      },
                    ],
                  });
                }
              }
            } else {
              if (args.provider.id === "tiktok") {
                if (!args.profile.refreshToken || !args.profile.accessToken) {
                  throw new Error("No refresh token or access token");
                }
                const creatorId = await ctx.db.insert("creators", {
                  userId: user._id,
                  isPublic: true,
                });
                await ctx.db.insert("creatorAuthTokens", {
                  creatorId: creatorId,
                  tiktok: [
                    {
                      handle: args.profile.email,
                      accessToken: args.profile.accessToken,
                      refreshToken: args.profile.refreshToken,
                      isPublic: true,
                    },
                  ],
                });
              } else if (args.provider.id === "instagram") {
                if (!args.profile.accessToken) {
                  throw new Error("No access token");
                }
                const creatorId = await ctx.db.insert("creators", {
                  userId: user._id,
                  isPublic: true,
                });
                await ctx.scheduler.runAfter(
                  0,
                  internal.socials.saveInstagramAccessToken,
                  {
                    creatorId: creatorId,
                    handle: args.profile.email as string,
                    shortLivedAccessToken: args.profile.accessToken as string,
                  },
                );
              } else if (args.provider.id === "youtube") {
                if (!args.profile.refreshToken || !args.profile.accessToken) {
                  throw new Error("No refresh token or access token");
                }
                const creatorId = await ctx.db.insert("creators", {
                  userId: user._id,
                  isPublic: true,
                });

                await ctx.db.insert("creatorAuthTokens", {
                  creatorId: creatorId,
                  youtube: [
                    {
                      handle: args.profile.name,
                      accessToken: args.profile.accessToken,
                      refreshToken: args.profile.refreshToken,
                      isPublic: true,
                    },
                  ],
                });
              }
            }
            await ctx.scheduler.runAfter(
              2000,
              internal.socials.updateCreatorStats,
              {
                userId: user._id,
              },
            );
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            return user._id as any;
          }
        }
      } else {
        // returning undefined will trigger the default implementation
        return undefined;
      }
    },
    async afterUserCreatedOrUpdated(ctx, args) {
      const user = await ctx.db.get(args.userId);
      if (!user) return;

      const creator = await ctx.db
        .query("creators")
        // @ts-expect-error - this is a bug in the type system
        .withIndex("by_user", (q) => q.eq("userId", user._id))
        .first();

      const isFounder = await ctx.db
        .query("appFounders")
        // @ts-expect-error - this is a bug in the type system
        .withIndex("by_user", (q) => q.eq("userId", user._id))
        .first();

      if (creator || isFounder) return;

      // Set user as creator by default
      await ctx.db.insert("creators", {
        userId: args.userId,
        isPublic: true,
      });

      try {
        const resend = new Resend(process.env.AUTH_RESEND_KEY);
        await resend.contacts.create({
          email: user.email,
          firstName: user.name?.split(" ")[0] || "",
          lastName: user.name?.split(" ")[1] || "",
          unsubscribed: false,
          audienceId: "b72d8545-1bfa-4bbd-80c3-cba9a05c40fb",
        });
      } catch (error) {
        console.error(`Failed to add contact ${user.email}:`, error);
      }
    },
  },
});
