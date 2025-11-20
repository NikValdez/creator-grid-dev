# CreatorGrid Platform - Technical Documentation

## Project Overview

**CreatorGrid** is a UGC (User Generated Content) marketplace platform that connects content creators with app founders/brands. The platform facilitates creator-brand partnerships through campaigns, manages video content creation and review workflows, tracks video performance, and processes payments based on flexible contract terms.

### What the Platform Does

**For App Founders/Brands:**

- Create and manage campaigns to find creators
- Set up contracts with flexible payment terms (flat fees, CPM rates, or combinations)
- Review and approve creator videos through multi-stage workflows (AI, Team, Brand)
- Track video performance and analytics
- Process payments to creators automatically or manually
- Sign formal contracts with creators via PDF signing

**For Content Creators:**

- Discover and apply to campaigns
- Connect social media accounts (TikTok, Instagram, YouTube)
- Create and submit videos for review
- Track video performance and earnings
- Receive payments via Stripe Connect or bank transfer
- Sign contracts with brands

## Core Workflows

### 1. Campaign & Contract Lifecycle

1. **Founder creates a campaign** → Defines campaign details, creator criteria, payment terms
2. **Creators apply** → Submit applications with portfolio links
3. **Founder approves applications** → Creates contracts with specific terms
4. **Creator accepts contract** → Partnership begins
5. **Creator creates content** → Submits videos for review (or posts directly if allowed)
6. **Video review process** → AI/Team/Brand review stages (configurable per campaign)
7. **Videos tracked** → Automatic or manual tracking of published videos
8. **Earnings calculated** → Based on views, flat fees, and CPM rates
9. **Contract completes** → Payment processed after cutoff periods
10. **Payment sent** → Via Stripe Connect or manual bank transfer

### 2. Video Review Workflow

Videos go through a configurable multi-stage approval process:

- **AI Review** (optional) - Automated content review
- **Team Review** (optional) - CreatorGrid team review
- **Brand Review** (optional) - Final founder approval

Each stage can approve (move to next stage) or reject (with feedback). Creators can contest rejections. See [Video Review Workflow](./video-review-workflow.md) for details.

### 3. Payment Processing

Two payment methods supported:

- **Stripe Connect** - Automatic payment processing with 20% platform fee
- **Manual Bank Transfer** - Founder processes payment manually, platform fee charged automatically

Payments are calculated based on:

- Flat fees (time-based or per-video)
- CPM rates (per-video or aggregate views)
- Cutoff periods for view accumulation

See [Payment System](./payment-system.md) and [Earnings Calculation](./earnings-calculation.md) for details.

### 4. Social Media Integration

Platform integrates with TikTok, Instagram, and YouTube to:

- Authenticate creators via OAuth
- Track videos automatically or manually
- Fetch video analytics (views, likes, comments, shares)
- Refresh OAuth tokens automatically
- Download videos for review

See [Social Media Integration](./social-media-integration.md) for platform-specific details.

## Technology Stack

### Backend

- **Convex** - Reactive, type-safe backend with real-time subscriptions
- **Convex Auth** - Authentication system with email, Google, TikTok, Instagram, YouTube OAuth
- **Stripe** - Payment processing and Connect accounts
- **Resend** - Email delivery
- **React Email** - Email templates

### Frontend

- **React 18** - UI framework
- **TanStack Router** - File-based routing
- **TanStack Query** - Data fetching and caching
- **Tailwind CSS** - Styling
- **shadcn/ui** - Component library
- **Radix UI** - Accessible component primitives

### External Services

- **Stripe** - Payments and Connect accounts
- **TikTok API** - Video tracking and analytics
- **Instagram Graph API** - Video tracking and analytics
- **YouTube Data API** - Video tracking and analytics
- **Apify** - Video downloads and profile scraping
- **OpenAI/Google AI** - AI video review (external service)

## Architecture Overview

### Database Schema (Convex)

**Core Entities:**

- `users` - User accounts (creators and founders)
- `creators` - Creator profiles
- `apps` - App/brand profiles
- `campaigns` - Marketing campaigns
- `creatorContracts` - Creator-brand partnerships
- `contractVideos` - Published videos tracked for contracts
- `creatorVideoVersion` - Pre-publish video projects
- `creatorApplications` - Creator applications to campaigns

**Supporting Tables:**

- `contractFormalAgreements` - PDF contract signing
- `contractVideoDiscussions` - Video review discussions/comments
- `creatorAuthTokens` - OAuth tokens for social platforms
- `stripeConnectAccounts` - Stripe Connect account mappings
- `notifications` - User notifications
- `chatMessages` - Creator-founder messaging

### Convex Functions

**Queries** - Read-only database operations

- `getCampaigns`, `getContracts`, `getVideos`, etc.

**Mutations** - Write operations

- `createCampaign`, `approveApplication`, `submitVideoForReview`, etc.

**Actions** - External API calls

- `makePayment`, `getVideoStats`, `refreshAccessToken`, etc.

**Internal Functions** - Called by other Convex functions

- `updateVideoStats`, `autoTrackSocials`, `generatePaymentInvoices`, etc.

### Frontend Structure

```
src/
├── routes/              # TanStack Router routes
│   ├── _app/           # Authenticated routes
│   │   ├── dashboard/  # Creator and founder dashboards
│   │   ├── campaigns/   # Campaign management
│   │   ├── partnerships/# Contract management
│   │   └── settings/    # User settings
│   └── index.tsx        # Landing page
├── components/          # React components
│   ├── Apps/           # App/brand components
│   ├── Creators/       # Creator components
│   ├── Partnership/    # Contract components
│   └── VideoPreview/   # Video review components
├── hooks/              # Custom React hooks
├── utils/              # Utility functions
└── state/              # Zustand state management
```

## Key Features

### Campaign Management

- Public and private campaigns
- Creator application system with AI analysis
- Campaign types: Creator-in-Residence, Influencer, Challenge
- Flexible creator criteria and eligibility rules

### Contract System

- Flexible payment terms (flat fees, CPM, combinations)
- Multiple payment models (per-video CPM, total views CPM)
- Cutoff periods for view accumulation
- Contract revisions and extensions
- Formal PDF contract signing

### Video Review

- Multi-stage approval (AI → Team → Brand)
- Configurable per campaign
- Discussion threads with attachments
- Contest/revision workflows
- Video projects (pre-publish) and published videos

### Payment Processing

- Stripe Connect for automatic payments
- Manual bank transfer support
- 20% platform fee
- Invoice generation (PDF)
- Payment eligibility checks

### Social Media Integration

- OAuth for TikTok, Instagram, YouTube
- Automatic token refresh
- Video tracking (automatic or manual)
- Analytics fetching
- Video downloads

### Automation

- Cron jobs for video tracking
- Automated stats updates
- Token refresh scheduling
- Contract completion handling
- Email notifications

## Advanced Concepts

The following systems are complex and have dedicated documentation:

### [Video Review Workflow](./video-review-workflow.md)

Multi-stage approval system with AI, Team, and Brand review stages. Covers state transitions, approval/rejection flows, and contest workflows.

**When to read**: Implementing review features, understanding video status transitions, debugging approval issues.

### [Payment System](./payment-system.md)

Payment processing with Stripe Connect and Manual Bank Transfer. Includes invoice generation, platform fee calculation, and payment eligibility.

**When to read**: Implementing payment features, debugging payment issues, understanding invoice generation.

### [Earnings Calculation](./earnings-calculation.md)

Complex earnings calculation supporting flat fees, CPM rates, cutoff periods, and max payout caps. Explains the three earnings components and calculation logic.

**When to read**: Calculating creator earnings, debugging payment amounts, understanding contract terms.

### [Social Media Integration](./social-media-integration.md)

OAuth token management, video tracking, and analytics fetching for TikTok, Instagram, and YouTube. Documents platform-specific API quirks and token refresh workflows.

**When to read**: Integrating social platforms, debugging OAuth issues, understanding video tracking.

### [Contract Signing Workflow](./contract-signing.md)

Multi-party PDF contract signing with configurable signature fields. Covers PDF manipulation, signature positioning, and signed document generation.

**When to read**: Implementing contract signing, debugging PDF generation, understanding signature workflows.

### [Cron Jobs & Automated Tasks](./cron-jobs.md)

Automated batch processing for video tracking, stats updates, token refresh, and contract completion. Documents batch processing patterns and rate limiting.

**When to read**: Understanding automated tasks, debugging cron jobs, implementing new scheduled tasks.

## Getting Started

### Prerequisites

- Node.js 18+
- Convex account
- Stripe account (for payments)
- Social media API credentials (TikTok, Instagram, YouTube)
- Apify account (for video downloads)

### Setup

1. Clone the repository
2. Install dependencies: `npm install`
3. Set up Convex: `npx convex dev`
4. Configure environment variables (see `.env.example`)
5. Run development server: `npm run dev`

## Codebase Organization

### Backend (`convex/`)

- `schema.ts` - Database schema definitions
- `auth.ts` - Authentication configuration
- `campaigns.ts` - Campaign management
- `partnerships.ts` - Contract management
- `videos.ts` - Video tracking and management
- `videoReview.ts` - Video review workflows
- `stripe.ts` - Payment processing
- `payouts.ts` - Payout management
- `socials.ts` - Social media integrations
- `contractFormalAgreements.ts` - Contract signing
- `crons.ts` - Automated tasks
- `helpers.ts` - Utility functions (earnings calculation, etc.)
- `email/` - Email templates

### Frontend (`src/`)

- `routes/` - TanStack Router file-based routes
- `components/` - React components organized by feature
- `hooks/` - Custom React hooks
- `utils/` - Utility functions
- `state/` - Zustand stores
- `constants/` - App constants

## Common Development Tasks

### Adding a New Campaign Type

1. Update `campaigns` schema in `convex/schema.ts`
2. Add UI in `src/components/Apps/Campaigns/`
3. Update campaign creation/editing logic
4. Add any type-specific workflows

### Adding a New Payment Method

1. Update payment processing in `convex/stripe.ts`
2. Add UI for payment method selection
3. Update invoice generation if needed
4. Test payment flow end-to-end

### Adding a New Social Platform

1. Add OAuth provider in `convex/auth.ts`
2. Add token storage in `creatorAuthTokens` schema
3. Implement API calls in `convex/socials.ts`
4. Add token refresh logic
5. Update video tracking and stats fetching

### Debugging Payment Issues

1. Check contract status and dates
2. Verify cutoff periods have passed
3. Check creator invoice upload (for manual payments)
4. Verify Stripe Connect account status
5. Review earnings calculation in `convex/helpers.ts`

### Debugging Video Tracking

1. Check OAuth token validity
2. Verify `trackAutomatically` field is set
3. Check contract status (must be active)
4. Review platform API responses
5. Check cron job execution logs

## Testing

- **Unit Tests**: Not currently implemented
- **Integration Tests**: Not currently implemented
- **Manual Testing**: Test workflows end-to-end in development
- **Production Monitoring**: Check Convex dashboard for function logs and errors

## Deployment

### Convex Deployment

```bash
npx convex deploy
```

### Frontend Deployment

```bash
npm run build
# Deploy dist/ folder to hosting service
```

### Environment Variables

Ensure all environment variables are set in:

- Convex dashboard (for backend)
- Hosting service (for frontend)

## Additional Resources

- [Convex Documentation](https://docs.convex.dev/)
- [TanStack Router Documentation](https://tanstack.com/router)
- [Stripe Connect Documentation](https://stripe.com/docs/connect)
- [TikTok API Documentation](https://developers.tiktok.com/)
- [Instagram Graph API Documentation](https://developers.facebook.com/docs/instagram-api)
- [YouTube Data API Documentation](https://developers.google.com/youtube/v3)

## Notes

- This documentation focuses on **complex, non-obvious** systems
- Simple CRUD operations and self-explanatory code are not documented
- Code examples are provided for key functions and patterns
- Edge cases and important gotchas are highlighted in each document
- The codebase is actively developed - some patterns may evolve
