/**
 * Centralized Analytics Event Names
 * Use these constants for all tracking events to ensure consistency
 */

// User Authentication Events
export const AUTH_EVENTS = {
  USER_SIGNED_UP: "User Signed Up",
  USER_SIGNED_IN: "User Signed In",
  USER_SIGNED_OUT: "User Signed Out",
  USER_DAILY_LOGIN: "User Daily Login",
  VERIFICATION_CODE_SENT: "Verification Code Sent",
  VERIFICATION_CODE_VERIFIED: "Verification Code Verified",
  PASSWORD_RESET_REQUESTED: "Password Reset Requested",
  PASSWORD_RESET_COMPLETED: "Password Reset Completed",
} as const;

// Onboarding Events
export const ONBOARDING_EVENTS = {
  ONBOARDING_STARTED: "Onboarding Started",
  ONBOARDING_STEP_COMPLETED: "Onboarding Step Completed",
  ONBOARDING_PROFILE_DETAILS_COMPLETED: "Onboarding Profile Details Completed",
  USER_TYPE_SELECTED: "User Type Selected",
  CREATOR_PROFILE_CREATED: "Creator Profile Created",
  APP_CREATED: "App Created",
  ONBOARDING_COMPLETED: "Onboarding Completed",
} as const;

// Social Account Events
export const SOCIAL_EVENTS = {
  CONNECTION_ATTEMPTED: "Social Account Connection Attempted",
  CONNECTION_SUCCESSFUL: "Social Account Connected Successfully",
  CONNECTION_FAILED: "Social Account Connection Failed",
  ADDITIONAL_ACCOUNT_CONNECTED: "Additional Social Account Connected",
  ACCOUNT_DISCONNECTED: "Social Account Disconnected",
  ACCOUNT_RECONNECTED: "Social Account Reconnected",
  STATS_REFRESHED: "Social Account Stats Refreshed",
} as const;

// Stripe Payment Events
export const STRIPE_EVENTS = {
  // Payment Setup (Founder Cards)
  PAYMENT_METHOD_SETUP_INITIATED: "Stripe Payment Method Setup Initiated",
  PAYMENT_METHOD_SETUP_COMPLETED: "Stripe Payment Method Setup Completed",
  PAYMENT_METHOD_SETUP_FAILED: "Stripe Payment Method Setup Failed",
  PAYMENT_METHOD_REMOVED: "Stripe Payment Method Removed",

  // Connect Account (Creator Payouts)
  CONNECT_ACCOUNT_CREATION_INITIATED:
    "Stripe Connect Account Creation Initiated",
  CONNECT_ACCOUNT_CREATION_COMPLETED:
    "Stripe Connect Account Creation Completed",
  CONNECT_ACCOUNT_CREATION_FAILED: "Stripe Connect Account Creation Failed",
  CONNECT_ACCOUNT_ONBOARDING_STARTED:
    "Stripe Connect Account Onboarding Started",
  CONNECT_ACCOUNT_ONBOARDING_COMPLETED:
    "Stripe Connect Account Onboarding Completed",
  CONNECT_ACCOUNT_VIEWED: "Stripe Connect Account Dashboard Viewed",

  // Payments
  PAYMENT_INITIATED: "Payment Initiated",
  PAYMENT_COMPLETED: "Payment Completed",
  PAYMENT_FAILED: "Payment Failed",
  PAYOUT_INITIATED: "Payout Initiated",
  PAYOUT_COMPLETED: "Payout Completed",
  PAYOUT_FAILED: "Payout Failed",
} as const;

// App/Campaign Management Events
export const APP_EVENTS = {
  APP_CREATED: "App Created",
  APP_UPDATED: "App Updated",
  APP_DELETED: "App Deleted",
  APP_SETTINGS_VIEWED: "App Settings Viewed",
} as const;

export const CAMPAIGN_EVENTS = {
  CAMPAIGN_CREATED: "Campaign Created",
  CAMPAIGN_UPDATED: "Campaign Updated",
  CAMPAIGN_DELETED: "Campaign Deleted",
  CAMPAIGN_LAUNCHED: "Campaign Launched",
  CAMPAIGN_PAUSED: "Campaign Paused",
  CAMPAIGN_ENDED: "Campaign Ended",
  CAMPAIGN_VIEWED: "Campaign Viewed",
  CAMPAIGN_ANALYTICS_VIEWED: "Campaign Analytics Viewed",
} as const;

// Partnership/Contract Events
export const PARTNERSHIP_EVENTS = {
  CAMPAIGN_JOINED: "Campaign Joined",
  APPLICATION_SUBMITTED: "Partnership Application Submitted",
  APPLICATION_APPROVED: "Partnership Application Approved",
  APPLICATION_REJECTED: "Partnership Application Rejected",
  CONTRACT_SIGNED: "Contract Signed",
  CONTRACT_VIEWED: "Contract Viewed",
  CONTRACT_DISPUTED: "Contract Disputed",
} as const;

// Video Events
export const VIDEO_EVENTS = {
  VIDEO_UPLOAD_INITIATED: "Video Upload Initiated",
  VIDEO_UPLOAD_COMPLETED: "Video Upload Completed",
  VIDEO_UPLOAD_FAILED: "Video Upload Failed",
  VIDEO_SUBMITTED: "Video Submitted for Review",
  VIDEO_AI_REVIEWED: "Video AI Reviewed",
  VIDEO_APPROVED: "Video Approved",
  VIDEO_REJECTED: "Video Rejected",
  VIDEO_ANALYTICS_UPDATED: "Video Analytics Updated",
  VIDEO_VIEWED: "Video Viewed",
  VIDEO_DELETED: "Video Deleted",
} as const;

// Chat Events
export const CHAT_EVENTS = {
  CHAT_OPENED: "Chat Opened",
  CHAT_CLOSED: "Chat Closed",
  MESSAGE_SENT: "Message Sent",
  MESSAGE_RECEIVED: "Message Received",
} as const;

// Navigation Events
export const NAVIGATION_EVENTS = {
  PAGE_VIEWED: "Page Viewed",
  DASHBOARD_VIEWED: "Dashboard Viewed",
  SETTINGS_VIEWED: "Settings Viewed",
  BILLING_VIEWED: "Billing Settings Viewed",
  GROW_STUDIO_ACCESSED: "Grow Studio Accessed",
  PARTNERSHIPS_VIEWED: "Partnerships Page Viewed",
} as const;

// Grow Studio Events (Content Generator)
export const GROW_EVENTS = {
  HOOK_BATCH_GENERATED: "Hook Batch Generated",
  HOOK_GENERATION_COMPLETED: "Hook Generation Completed",
  ADDITIONAL_HOOKS_GENERATED: "Additional Hook Generation Completed",
  HOOK_VARIATIONS_GENERATED: "User generated variations of a hook",
  HOOK_COPIED: "Hook Action Taken", // with action: "copy_to_clipboard"
  HOOK_LIKED: "Hook Action Taken", // with action: "like"/"unlike"
  HOOK_MARKED_FILMED: "Hook Action Taken", // with action: "mark_as_filmed"
  HOOK_MARKED_POSTED: "Hook Action Taken", // with action: "mark_as_posted"
  HOOK_REMOVED: "Hook Action Taken", // with action: "remove_variation"
  DIALOG_VIEW_CHANGED: "Dialog View Changed",
  MONETIZE_CLICKED: "Monetize Button Clicked",
} as const;

// Invite Events
export const INVITE_EVENTS = {
  INVITE_SENT: "Invite Sent",
  INVITE_ACCEPTED: "Invite Accepted",
  INVITE_REJECTED: "Invite Rejected",
  INVITE_VIEWED: "Invite Viewed",
} as const;

// UTM Tracking
export const UTM_EVENTS = {
  UTM_CAMPAIGN_LANDING: "UTM Campaign Landing",
} as const;

// A/B Test Events
export const EXPERIMENT_EVENTS = {
  ONBOARDING_REDIRECT: "Onboarding Redirect Experiment",
} as const;

// Errors and Issues
export const ERROR_EVENTS = {
  ERROR_OCCURRED: "Error Occurred",
  API_ERROR: "API Error",
  NETWORK_ERROR: "Network Error",
} as const;

// Export all event constants
export const ANALYTICS_EVENTS = {
  ...AUTH_EVENTS,
  ...ONBOARDING_EVENTS,
  ...SOCIAL_EVENTS,
  ...STRIPE_EVENTS,
  ...APP_EVENTS,
  ...CAMPAIGN_EVENTS,
  ...PARTNERSHIP_EVENTS,
  ...VIDEO_EVENTS,
  ...CHAT_EVENTS,
  ...NAVIGATION_EVENTS,
  ...GROW_EVENTS,
  ...INVITE_EVENTS,
  ...UTM_EVENTS,
  ...EXPERIMENT_EVENTS,
  ...ERROR_EVENTS,
} as const;

// Type for all event names
export type AnalyticsEvent =
  (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS];
