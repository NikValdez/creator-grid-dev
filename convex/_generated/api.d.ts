/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as analytics from "../analytics.js";
import type * as app from "../app.js";
import type * as applications from "../applications.js";
import type * as apps from "../apps.js";
import type * as auth from "../auth.js";
import type * as campaigns from "../campaigns.js";
import type * as chats from "../chats.js";
import type * as competitors from "../competitors.js";
import type * as constants from "../constants.js";
import type * as contractFormalAgreements from "../contractFormalAgreements.js";
import type * as contractRevisions from "../contractRevisions.js";
import type * as creator_internal_videos from "../creator_internal_videos.js";
import type * as creators from "../creators.js";
import type * as creatoruploads from "../creatoruploads.js";
import type * as crons from "../crons.js";
import type * as dashboard from "../dashboard.js";
import type * as email_index from "../email/index.js";
import type * as email_templates_creatorEmail from "../email/templates/creatorEmail.js";
import type * as email_templates_founderEmail from "../email/templates/founderEmail.js";
import type * as email_templates_subscriptionEmail from "../email/templates/subscriptionEmail.js";
import type * as email_templates_supportRequestEmail from "../email/templates/supportRequestEmail.js";
import type * as env from "../env.js";
import type * as exp__creatorInsights from "../exp__creatorInsights.js";
import type * as exp__supportRequests from "../exp__supportRequests.js";
import type * as generate from "../generate.js";
import type * as helpers from "../helpers.js";
import type * as hooks from "../hooks.js";
import type * as http from "../http.js";
import type * as invites from "../invites.js";
import type * as migrations from "../migrations.js";
import type * as mixpanel from "../mixpanel.js";
import type * as node from "../node.js";
import type * as notifications from "../notifications.js";
import type * as onboarding from "../onboarding.js";
import type * as otp_ResendOTP from "../otp/ResendOTP.js";
import type * as otp_VerificationCodeEmail from "../otp/VerificationCodeEmail.js";
import type * as partnerships from "../partnerships.js";
import type * as payouts from "../payouts.js";
import type * as resend from "../resend.js";
import type * as socials from "../socials.js";
import type * as stripe from "../stripe.js";
import type * as stripeApp from "../stripeApp.js";
import type * as topyappers from "../topyappers.js";
import type * as videoApprovalHelpers from "../videoApprovalHelpers.js";
import type * as videoReview from "../videoReview.js";
import type * as videos from "../videos.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

/**
 * A utility for referencing Convex functions in your app's API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
declare const fullApi: ApiFromModules<{
  analytics: typeof analytics;
  app: typeof app;
  applications: typeof applications;
  apps: typeof apps;
  auth: typeof auth;
  campaigns: typeof campaigns;
  chats: typeof chats;
  competitors: typeof competitors;
  constants: typeof constants;
  contractFormalAgreements: typeof contractFormalAgreements;
  contractRevisions: typeof contractRevisions;
  creator_internal_videos: typeof creator_internal_videos;
  creators: typeof creators;
  creatoruploads: typeof creatoruploads;
  crons: typeof crons;
  dashboard: typeof dashboard;
  "email/index": typeof email_index;
  "email/templates/creatorEmail": typeof email_templates_creatorEmail;
  "email/templates/founderEmail": typeof email_templates_founderEmail;
  "email/templates/subscriptionEmail": typeof email_templates_subscriptionEmail;
  "email/templates/supportRequestEmail": typeof email_templates_supportRequestEmail;
  env: typeof env;
  exp__creatorInsights: typeof exp__creatorInsights;
  exp__supportRequests: typeof exp__supportRequests;
  generate: typeof generate;
  helpers: typeof helpers;
  hooks: typeof hooks;
  http: typeof http;
  invites: typeof invites;
  migrations: typeof migrations;
  mixpanel: typeof mixpanel;
  node: typeof node;
  notifications: typeof notifications;
  onboarding: typeof onboarding;
  "otp/ResendOTP": typeof otp_ResendOTP;
  "otp/VerificationCodeEmail": typeof otp_VerificationCodeEmail;
  partnerships: typeof partnerships;
  payouts: typeof payouts;
  resend: typeof resend;
  socials: typeof socials;
  stripe: typeof stripe;
  stripeApp: typeof stripeApp;
  topyappers: typeof topyappers;
  videoApprovalHelpers: typeof videoApprovalHelpers;
  videoReview: typeof videoReview;
  videos: typeof videos;
}>;
declare const fullApiWithMounts: typeof fullApi;

export declare const api: FilterApi<
  typeof fullApiWithMounts,
  FunctionReference<any, "public">
>;
export declare const internal: FilterApi<
  typeof fullApiWithMounts,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: {
    lib: {
      checkRateLimit: FunctionReference<
        "query",
        "internal",
        {
          config:
            | {
                capacity?: number;
                kind: "token bucket";
                maxReserved?: number;
                period: number;
                rate: number;
                shards?: number;
                start?: null;
              }
            | {
                capacity?: number;
                kind: "fixed window";
                maxReserved?: number;
                period: number;
                rate: number;
                shards?: number;
                start?: number;
              };
          count?: number;
          key?: string;
          name: string;
          reserve?: boolean;
          throws?: boolean;
        },
        { ok: true; retryAfter?: number } | { ok: false; retryAfter: number }
      >;
      clearAll: FunctionReference<
        "mutation",
        "internal",
        { before?: number },
        null
      >;
      getServerTime: FunctionReference<"mutation", "internal", {}, number>;
      getValue: FunctionReference<
        "query",
        "internal",
        {
          config:
            | {
                capacity?: number;
                kind: "token bucket";
                maxReserved?: number;
                period: number;
                rate: number;
                shards?: number;
                start?: null;
              }
            | {
                capacity?: number;
                kind: "fixed window";
                maxReserved?: number;
                period: number;
                rate: number;
                shards?: number;
                start?: number;
              };
          key?: string;
          name: string;
          sampleShards?: number;
        },
        {
          config:
            | {
                capacity?: number;
                kind: "token bucket";
                maxReserved?: number;
                period: number;
                rate: number;
                shards?: number;
                start?: null;
              }
            | {
                capacity?: number;
                kind: "fixed window";
                maxReserved?: number;
                period: number;
                rate: number;
                shards?: number;
                start?: number;
              };
          shard: number;
          ts: number;
          value: number;
        }
      >;
      rateLimit: FunctionReference<
        "mutation",
        "internal",
        {
          config:
            | {
                capacity?: number;
                kind: "token bucket";
                maxReserved?: number;
                period: number;
                rate: number;
                shards?: number;
                start?: null;
              }
            | {
                capacity?: number;
                kind: "fixed window";
                maxReserved?: number;
                period: number;
                rate: number;
                shards?: number;
                start?: number;
              };
          count?: number;
          key?: string;
          name: string;
          reserve?: boolean;
          throws?: boolean;
        },
        { ok: true; retryAfter?: number } | { ok: false; retryAfter: number }
      >;
      resetRateLimit: FunctionReference<
        "mutation",
        "internal",
        { key?: string; name: string },
        null
      >;
    };
    time: {
      getServerTime: FunctionReference<"mutation", "internal", {}, number>;
    };
  };
};
