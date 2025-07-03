import { Infer, v } from "convex/values";
import { defineSchema, defineTable } from "convex/server";

import { authTables } from "@convex-dev/auth/server";

//TODO: add a little badge after applying to an app while the application is pending

export const CURRENCIES = {
  USD: "usd",
  EUR: "eur",
  GBP: "gbp",
} as const;
export const currencyValidator = v.union(
  v.literal(CURRENCIES.USD),
  v.literal(CURRENCIES.EUR),
  v.literal(CURRENCIES.GBP),
);
export type Currency = Infer<typeof currencyValidator>;

export const INTERVALS = {
  MONTH: "month",
  YEAR: "year",
} as const;
export const intervalValidator = v.union(
  v.literal(INTERVALS.MONTH),
  v.literal(INTERVALS.YEAR),
);
export type Interval = Infer<typeof intervalValidator>;

export const PLANS = {
  FREE: "free",
  PRO: "pro",
} as const;
export const planKeyValidator = v.union(
  v.literal(PLANS.FREE),
  v.literal(PLANS.PRO),
);
export type PlanKey = Infer<typeof planKeyValidator>;

const priceValidator = v.object({
  stripeId: v.string(),
  amount: v.number(),
});
const pricesValidator = v.object({
  [CURRENCIES.USD]: priceValidator,
  [CURRENCIES.EUR]: priceValidator,
  [CURRENCIES.GBP]: priceValidator,
});

export const appFields = {
  name: v.string(),
  description: v.string(),
  logo: v.optional(v.union(v.string(), v.id("_storage"))),
  creatorBrief: v.optional(v.string()), // To be removed
  budgetCpmMin: v.optional(v.number()), // To be removed
  budgetCpmMax: v.optional(v.number()), // To be removed
  budgetFlatFeeMin: v.optional(v.number()), // To be removed
  budgetFlatFeeMax: v.optional(v.number()), // To be removed
  status: v.optional(v.union(v.literal("active"), v.literal("inactive"))), // To be removed
  testflight: v.optional(v.string()),
  website: v.optional(v.string()),
  iosAppStoreLink: v.optional(v.string()),
  androidAppStoreLink: v.optional(v.string()),
};

export const userFields = {
  name: v.optional(v.string()),
  image: v.optional(v.union(v.string(), v.id("_storage"))),
  email: v.optional(v.string()),
  emailVerificationTime: v.optional(v.number()),
  phone: v.optional(v.string()),
  phoneVerificationTime: v.optional(v.number()),
  isAnonymous: v.optional(v.boolean()),
  customerId: v.optional(v.string()),
};

const schema = defineSchema({
  ...authTables,
  users: defineTable(userFields)
    .searchIndex("search_name", {
      searchField: "name",
    })
    .index("email", ["email"])
    .index("customerId", ["customerId"]),

  campaigns: defineTable({
    name: v.string(),
    appId: v.id("apps"),
    status: v.union(v.literal("active"), v.literal("ended")),
    type: v.union(
      v.literal("CiR"),
      v.literal("influencer"),
      v.literal("challenge"),
    ), // CiR = Creator in Residence, Influencer = Influencer campaign, Challenge = Challenge campaign

    isPublic: v.boolean(), // if true, the campaign is public and can be seen by all creators & can be applied to by all creators

    applicationNotRequired: v.optional(v.boolean()), // if true, creators will automatically get added to the campaign
    allowedChannels: v.optional(
      v.array(
        v.union(
          v.literal("tiktok"),
          v.literal("youtube"),
          v.literal("instagram"),
        ),
      ),
    ),

    validationRequirements: v.optional(v.string()), // for challenge campaigns, what counts as a valid post

    creatorCriteria: v.optional(
      v.array(
        v.object({
          title: v.string(),
          description: v.string(),
          weight: v.optional(v.number()),
        }),
      ),
    ),

    creatorBrief: v.optional(v.string()),
    budgetCpmMin: v.optional(v.number()),
    budgetCpmMax: v.optional(v.number()),
    predefinedCpm: v.optional(v.number()), // for challenge campaigns, this is the cpm that will be used for all creators
    budgetFlatFeeMin: v.optional(v.number()),
    budgetFlatFeeMax: v.optional(v.number()),
    endDate: v.optional(v.number()),
  })
    .index("by_app", ["appId"])
    .index("by_status_and_isPublic", ["status", "isPublic"]),

  creators: defineTable({
    userId: v.id("users"),
    bio: v.optional(v.string()),
    isPublic: v.optional(v.boolean()),
  })
    .index("by_user", ["userId"])
    .index("by_isPublic", ["isPublic"]),

  creatorAuthTokens: defineTable({
    creatorId: v.id("creators"),
    instagram: v.optional(
      v.array(
        v.object({
          handle: v.string(),
          followerCount: v.optional(v.number()),
          postCount: v.optional(v.number()),
          isPublic: v.boolean(),
          accessToken: v.string(),
          trackAutomatically: v.optional(v.array(v.id("creatorContracts"))),
        }),
      ),
    ),
    tiktok: v.optional(
      v.array(
        v.object({
          handle: v.string(),
          followerCount: v.optional(v.number()),
          postCount: v.optional(v.number()),
          isPublic: v.boolean(),
          accessToken: v.string(),
          refreshToken: v.string(),
          trackAutomatically: v.optional(v.array(v.id("creatorContracts"))),
        }),
      ),
    ),
    youtube: v.optional(
      v.array(
        v.object({
          handle: v.string(), // this is the channel name
          // TODO: add actual handle
          followerCount: v.optional(v.number()),
          postCount: v.optional(v.number()),
          isPublic: v.boolean(),
          accessToken: v.string(),
          refreshToken: v.string(),
          trackAutomatically: v.optional(v.array(v.id("creatorContracts"))),
        }),
      ),
    ),
  }).index("by_creator", ["creatorId"]),

  // Table to track creator applications (as in applying to create content for an app) to apps
  creatorApplications: defineTable({
    campaignId: v.optional(v.id("campaigns")),
    creatorId: v.id("creators"),
    appId: v.id("apps"),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected"),
    ),
    // Application details
    message: v.optional(v.string()), // Creator's pitch/message
    links: v.optional(v.array(v.id("_storage"))), // array of links to videos (most likely unlisted yt videos)
    // Timestamps
    respondedAt: v.optional(v.number()),
    // If rejected, optional reason
    rejectionReason: v.optional(v.string()),

    //TODO: make sure to not return this in the api unless it's the founder requesting the data
    aiAnalysis: v.optional(
      v.object({
        score: v.number(), // out of 100
        notes: v.string(),
      }),
    ),
  })
    .index("by_creator", ["creatorId"])
    .index("by_campaign", ["campaignId"])
    .index("by_campaign_and_creator", ["campaignId", "creatorId"])
    .index("by_app", ["appId"])
    .index("by_status", ["status"])
    .index("by_creator_and_app", ["creatorId", "appId"])
    .index("by_creator_and_status", ["creatorId", "status"])
    .index("by_app_and_status", ["appId", "status"]),

  creatorContractRevisions: defineTable({
    contractId: v.id("creatorContracts"),
    status: v.union(
      v.literal("pendingCreatorApproval"),
      v.literal("pendingAppFounderApproval"),
      v.literal("approved"),
      v.literal("rejected"),
    ),
    newEndDate: v.optional(v.number()),
  }).index("by_contract", ["contractId"]),

  // Table for creator contracts
  creatorContracts: defineTable({
    campaignId: v.id("campaigns"),
    creatorId: v.id("creators"),
    appId: v.id("apps"),
    // Contract status
    status: v.union(
      v.literal("pendingApproval"),
      v.literal("active"),
      v.literal("completed"),
      v.literal("terminated"),
    ),

    documents: v.optional(
      v.array(
        v.object({
          name: v.string(),
          url: v.union(v.string(), v.id("_storage")), // can be a url or uploaded file
          uploadedDate: v.number(),
          uploadedBy: v.optional(v.id("users")),
        }),
      ),
    ),

    // Contract terms
    startDate: v.number(),
    endDate: v.number(),

    currency: currencyValidator,

    // legacy fields
    requiredVideoCount: v.optional(v.number()),
    flatFeePerVideo: v.optional(v.number()),
    cpm: v.optional(v.number()),
    minimumViewsRequiredPerVideo: v.optional(v.number()),
    maximumPaymentCapPerVideo: v.optional(v.number()),

    // temporarily optional
    requiredVideos: v.optional(
      v.object({
        count: v.number(),
        duration: v.number(), // in days
      }),
    ),

    flatFee: v.optional(
      v.object({
        perVideo: v.optional(v.number()),
        timePeriod: v.optional(
          v.object({
            amount: v.number(),
            days: v.number(), // number of days (for full flexibility if people want to pay out every 10 days or something)
          }),
        ),
      }),
    ),

    cpmRate: v.optional(
      v.union(
        v.object({
          type: v.literal("totalViews"),
          threshold: v.number(), // 10K views
          rate: v.number(), // $2 CPM
          maxPayout: v.optional(v.number()),
          cutoffPeriod: v.number(), // this represents the number of days after the contract ends to calculate the total views to account for videos posted on the last day
        }),
        v.object({
          type: v.literal("perVideo"),
          threshold: v.number(), // 25K views
          rate: v.number(), // $3 CPM
          maxPayout: v.optional(v.number()),
          cutoffPeriod: v.number(), // this represents the number of days after a video is posted to calculate earnings
        }),
      ),
    ),

    // Payment tracking
    creatorInvoice: v.optional(v.union(v.string(), v.id("_storage"))), // url or file
    paidAmount: v.optional(v.number()),
    paymentDate: v.optional(v.number()),
    paymentReceipt: v.optional(v.union(v.string(), v.id("_storage"))), // url or file
  })
    .index("by_creator", ["creatorId"])
    .index("by_app", ["appId"])
    .index("by_campaign", ["campaignId"])
    .index("by_campaign_and_creator", ["campaignId", "creatorId"])
    .index("by_creator_and_app", ["creatorId", "appId"])
    .index("by_status", ["status"])
    .index("by_creator_and_status", ["creatorId", "status"])
    .index("by_creator_and_app_and_status", ["creatorId", "appId", "status"]),

  contractFormalAgreements: defineTable({
    contractId: v.id("creatorContracts"),
    document: v.id("_storage"), // Original contract document, gets replaced with signed version when complete

    // Store signature fields configuration for this specific contract
    signatureFields: v.array(
      v.object({
        fieldId: v.string(), // unique identifier for this field
        signerType: v.union(v.literal("company"), v.literal("creator")),
        fieldType: v.union(
          v.literal("signature"),
          v.literal("date"),
          v.literal("text"),
        ),
        label: v.string(), // e.g., "Founder Signature", "Contract Date", "Creator Name"
        position: v.object({
          x: v.number(), // x coordinate (percentage)
          y: v.number(), // y coordinate (percentage)
          pageNumber: v.number(), // which page this field is on (1-indexed)
        }),
        size: v.object({
          width: v.number(),
          height: v.number(),
        }),
        required: v.boolean(),
        placeholder: v.optional(v.string()),
      }),
    ),

    status: v.union(
      v.literal("pendingCompanySignature"), // Waiting for company to sign
      v.literal("pendingCreatorSignature"), // Waiting for creator to sign
      v.literal("signed"), // All parties have signed
      v.literal("cancelled"), // Process was cancelled
    ),

    createdBy: v.id("users"), // The founder who initiated the contract

    // Track each signature field completion
    signatureProgress: v.array(
      v.object({
        fieldId: v.string(), // matches template signatureFields.id
        signerType: v.union(v.literal("company"), v.literal("creator")),
        signerUserId: v.optional(v.id("users")), // who actually signed this field
        status: v.union(v.literal("pending"), v.literal("completed")),
        signedAt: v.optional(v.number()),
        value: v.optional(v.string()), // signature data (base64 for signatures, text for other fields)
      }),
    ),

    // Current signer (whose turn it is to sign)
    currentSignerType: v.optional(
      v.union(v.literal("company"), v.literal("creator")),
    ),
  })
    .index("by_contract", ["contractId"])
    .index("by_status", ["status"])
    .index("by_created_by", ["createdBy"])
    .index("by_current_signer", ["currentSignerType"]),

  // Table to track videos created under contracts
  contractVideos: defineTable({
    contractId: v.id("creatorContracts"),
    creatorId: v.id("creators"),
    appId: v.id("apps"),

    // this is mainly for challenge campaigns
    status: v.optional(
      v.union(
        v.literal("ai_reviewing"),
        v.literal("needs_manual_review"),
        v.literal("approved"),
        v.literal("rejected"),
      ),
    ),

    rejectionReason: v.optional(v.string()),
    contestReason: v.optional(v.string()), // reason provided by creator when contesting a rejection
    manualReviewReason: v.optional(v.string()), // reason provided by founder during manual review

    // Video details
    url: v.string(),
    title: v.optional(v.string()),
    postDate: v.optional(v.number()),
    platform: v.optional(v.string()), // e.g., "tiktok", "instagram", etc.
    utm: v.optional(v.string()), // link for utm tracking
    downloadUrl: v.optional(v.string()),

    // Metrics
    views: v.optional(v.number()),
    likes: v.optional(v.number()),
    comments: v.optional(v.number()),
    shares: v.optional(v.number()),
    bookmarks: v.optional(v.number()),

    // Earnings
    earnings: v.optional(v.number()),
    // to be removed
    isPaid: v.optional(v.boolean()),

    // Cronjob tracking
    lastUpdated: v.optional(v.number()),
  })
    .index("by_contract", ["contractId"])
    .index("by_creator", ["creatorId"])
    .index("by_app", ["appId"])
    .index("by_app_and_creator", ["appId", "creatorId"])
    .index("by_app_and_platform", ["appId", "platform"])
    .index("by_url_and_creator", ["url", "creatorId"])
    .index("by_contract_and_creator_and_app", [
      "contractId",
      "creatorId",
      "appId",
    ]),

  // Video Projects for giving feedback on a video that hasn't been published yet
  creatorVideoProjects: defineTable({
    contractId: v.id("creatorContracts"),
    title: v.string(),
    contractVideoId: v.optional(v.id("contractVideos")), // link the project to a contract video once it gets published
  }).index("by_contract", ["contractId"]),

  creatorVideoVersion: defineTable({
    projectId: v.id("creatorVideoProjects"),
    status: v.union(
      v.literal("draft"),
      v.literal("review"),
      v.literal("approved"),
      v.literal("needs_revision"),
    ),
    videoStorageId: v.id("_storage"),
  }).index("by_project", ["projectId"]),

  creatorVideoComments: defineTable({
    versionId: v.id("creatorVideoVersion"),
    author: v.id("users"),
    message: v.string(),
    timestampRange: v.object({
      start: v.number(),
      end: v.optional(v.number()),
    }),
    replyTo: v.optional(v.id("creatorVideoComments")),
    attachments: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          name: v.string(),
          type: v.string(), // MIME type
          size: v.number(),
        }),
      ),
    ),
    drawing: v.optional(v.string()), // SVG string for drawings
  }).index("by_version", ["versionId"]),

  chatMessages: defineTable({
    creatorId: v.id("creators"),
    appId: v.id("apps"),
    campaignId: v.optional(v.id("campaigns")),
    senderId: v.union(v.id("creators"), v.id("users")), // creator or founder
    message: v.string(),
    media: v.optional(v.id("_storage")),
  })
    .index("by_campaign_and_creator", ["campaignId", "creatorId"])
    .index("by_creator_and_app", ["creatorId", "appId"])
    .index("by_creator", ["creatorId"])
    .index("by_app", ["appId"]),

  apps: defineTable(appFields),

  // Junction table for founders and the apps they own
  appFounders: defineTable({
    userId: v.id("users"),
    appId: v.id("apps"),
    role: v.union(v.literal("admin")), // in case we want to add more roles with different permissions in the future
  })
    .index("by_user", ["userId"])
    .index("by_app", ["appId"])
    .index("by_user_and_app", ["userId", "appId"]), // For quick lookups of specific relationships

  // appFounderInvites
  appFounderInvites: defineTable({
    invitorId: v.id("users"),
    inviteeEmail: v.string(),
    appId: v.id("apps"),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected"),
    ),
  })
    .index("by_invitor", ["invitorId"])
    .index("by_invitee_email", ["inviteeEmail"])
    .index("by_invitee_email_and_app", ["inviteeEmail", "appId"])
    .index("by_app", ["appId"]),

  // creatorInvites - for app founders to invite creators with pre-defined contract terms
  creatorInvites: defineTable({
    invitorId: v.id("users"), // app founder who sent the invite
    inviteeEmail: v.string(), // creator's email
    campaignId: v.id("campaigns"),
    appId: v.id("apps"),
    status: v.union(
      v.literal("pending"),
      v.literal("accepted"),
      v.literal("rejected"),
    ),
    // Contract terms that will be applied when accepted
    startDate: v.number(),
    endDate: v.number(),
    currency: currencyValidator,

    // legacy fields
    requiredVideoCount: v.optional(v.number()),
    flatFeePerVideo: v.optional(v.number()),
    cpm: v.optional(v.number()),
    minimumViewsRequiredPerVideo: v.optional(v.number()),
    maximumPaymentCapPerVideo: v.optional(v.number()),

    // temporarily optional
    requiredVideos: v.optional(
      v.object({
        count: v.number(),
        duration: v.number(), // duration in days
      }),
    ),

    flatFee: v.optional(
      v.object({
        perVideo: v.optional(v.number()),
        timePeriod: v.optional(
          v.object({
            amount: v.number(),
            days: v.number(), // number of days (for full flexibility if people want to pay out every 10 days or something)
          }),
        ),
      }),
    ),

    cpmRate: v.optional(
      v.union(
        v.object({
          type: v.literal("totalViews"),
          threshold: v.number(), // 10K views
          rate: v.number(), // $2 CPM
          maxPayout: v.optional(v.number()),
          cutoffPeriod: v.number(), // this represents the number of days after the contract ends to calculate the total views to account for videos posted on the last day
        }),
        v.object({
          type: v.literal("perVideo"),
          threshold: v.number(), // 25K views
          rate: v.number(), // $3 CPM
          maxPayout: v.optional(v.number()),
          cutoffPeriod: v.number(), // this represents the number of days after a video is posted to calculate earnings
        }),
      ),
    ),
    // Optional custom message from founder
    customMessage: v.optional(v.string()),
    // Timestamp when responded
    respondedAt: v.optional(v.number()),
  })
    .index("by_invitor", ["invitorId"])
    .index("by_invitee_email", ["inviteeEmail"])
    .index("by_invitee_email_and_campaign", ["inviteeEmail", "campaignId"])
    .index("by_campaign", ["campaignId"])
    .index("by_app", ["appId"])
    .index("by_status", ["status"]),

  notifications: defineTable({
    userId: v.id("users"),
    message: v.string(),
    isRead: v.boolean(),
    redirectTo: v.optional(v.string()),

    appId: v.optional(v.id("apps")), // used to easily show all the notifications across all campaigns
    campaignId: v.optional(v.id("campaigns")), // used to pinpoint the specific campaign this notification is for

    creatorId: v.optional(v.id("creators")), // if the notification is for a creator
  })
    .index("by_user", ["userId"])
    .index("by_userId_and_creatorId", ["userId", "creatorId"])
    .index("by_userId_and_campaignId", ["userId", "campaignId"])
    .index("by_userId_and_appId", ["userId", "appId"]),

  // flow experimental product
  exp__creatorVideos: defineTable({
    creatorId: v.id("exp__creatorProfile"),
    videoUrl: v.string(),
    title: v.string(),
    views: v.number(),
    likes: v.number(),
    commentCount: v.number(),
    // should probably be it's own table
    comments: v.array(
      v.object({
        commentUsername: v.string(),
        commentText: v.string(),
      }),
    ),
    platform: v.string(),
    // should probably be it's own table
    transcript: v.optional(v.string()),
  })
    .index("byVideoId", ["videoUrl"])
    .index("byCreatorId", ["creatorId"]),

  exp__creatorProfile: defineTable({
    handle: v.string(),
    name: v.string(),
    image: v.optional(v.string()),
    bio: v.string(),
    followers: v.number(),
    videos: v.number(),
    contentNiche: v.optional(v.array(v.string())),
    topContentTopics: v.optional(v.array(v.string())),
    contentStyle: v.optional(v.string()),
    audienceAnalysis: v.optional(v.string()),
  }).index("byHandle", ["handle"]),

  // All stripe related tables are not currently used
  // and are mainly there in case we want to add payments
  // to the app in the future
  plans: defineTable({
    key: planKeyValidator,
    stripeId: v.string(),
    name: v.string(),
    description: v.string(),
    prices: v.object({
      [INTERVALS.MONTH]: pricesValidator,
      [INTERVALS.YEAR]: pricesValidator,
    }),
  })
    .index("key", ["key"])
    .index("stripeId", ["stripeId"]),
  subscriptions: defineTable({
    userId: v.id("users"),
    planId: v.id("plans"),
    priceStripeId: v.string(),
    stripeId: v.string(),
    currency: currencyValidator,
    interval: intervalValidator,
    status: v.string(),
    currentPeriodStart: v.number(),
    currentPeriodEnd: v.number(),
    cancelAtPeriodEnd: v.boolean(),
  })
    .index("userId", ["userId"])
    .index("stripeId", ["stripeId"]),
});

export default schema;
