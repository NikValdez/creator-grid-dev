import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

import { Id } from "@cvx/_generated/dataModel";
import { SITE_URL } from "@cvx/env";
import { currencyValidator } from "@cvx/schema";
import { internalAction } from "@cvx/_generated/server";
/* eslint-disable react-refresh/only-export-components */
import { render } from "@react-email/render";
import { sendEmail } from "@cvx/email";
import { v } from "convex/values";

type FounderInfoOptions = {
  appName: string;
  founderName?: string;
};

type ApplicationNotificationOptions = {
  campaignName: string;
  campaignId: Id<"campaigns">;
  creatorName: string | undefined;
  message?: string;
  links?: string[];
  creatorStats?: {
    platform: string;
    handle: string;
    followers: number;
    posts: number;
  }[];
};

type ContractStatusOptions = FounderInfoOptions & {
  creatorName: string;
  startDate: number;
  endDate: number;
  requiredVideos: {
    count: number;
    duration: number; // in days
  };
  flatFee?: {
    perVideo?: number;
    timePeriod?: {
      amount: number;
      days: number; // number of days (for full flexibility if people want to pay out every 10 days or something)
    };
  };
  cpmRate?: {
    type: "totalViews" | "perVideo";
    threshold: number;
    rate: number;
    maxPayout?: number;
    cutoffPeriod: number;
  };
  currency: "usd" | "eur" | "gbp";
  status: "approved" | "rejected";
};

type VideoSubmissionOptions = FounderInfoOptions & {
  creatorName: string;
  videoTitle: string;
  videoUrl: string;
  platform: string;
};

type CreatorInviteOptions = FounderInfoOptions & {
  creatorEmail: string;
  creatorName?: string;
  founderName: string;
  customMessage?: string;
  appDescription?: string;
  inviteId?: Id<"creatorInvites">;
  contractTerms: {
    startDate: number;
    endDate: number;
    requiredVideos: {
      count: number;
      duration: number; // in days
    };
    flatFee?: {
      perVideo?: number;
      timePeriod?: {
        amount: number;
        days: number; // number of days (for full flexibility if people want to pay out every 10 days or something)
      };
    };
    cpmRate?: {
      type: "totalViews" | "perVideo";
      threshold: number;
      rate: number;
      maxPayout?: number;
      cutoffPeriod: number;
    };
    currency: "usd" | "eur" | "gbp";
  };
  // Challenge campaign specific fields
  isChallengeCampaign?: boolean;
  challengeCpmReward?: number;
  validationRequirements?: string;
};

type ChatNotificationOptions = {
  appName: string;
  creatorName: string;
  message: string;
  hasMedia?: boolean;
  contractId: Id<"creatorContracts">;
};

type TeamInviteOptions = {
  appName: string;
  inviteId: Id<"appFounderInvites">;
  inviteeEmail: string;
  inviteeName?: string;
  inviterName: string;
  customMessage?: string;
  role?: string;
};

type VideoSubmissionForReviewOptions = FounderInfoOptions & {
  creatorName: string;
  projectTitle: string;
  contractId: Id<"creatorContracts">;
  projectId: Id<"creatorVideoProjects">;
  versionId: Id<"creatorVideoVersion">;
  submissionMessage?: string;
};

type ContractCompletionOptions = FounderInfoOptions & {
  creatorName: string;
  cutoffPeriod?: number;
};

type InvoiceUploadOptions = FounderInfoOptions & {
  creatorName: string;
  campaignName: string;
  contractId: Id<"creatorContracts">;
};

type ContractFullySignedFounderOptions = FounderInfoOptions & {
  creatorName: string;
  contractId: Id<"creatorContracts">;
};

type CreatorJoinedCampaignOptions = FounderInfoOptions & {
  creatorName: string;
  campaignName: string;
  contractId: Id<"creatorContracts">;
};

type VideoRejectionOptions = FounderInfoOptions & {
  creatorName: string;
  videoTitle: string;
  videoUrl: string;
  platform: string;
  rejectionReason: string;
  contractId: Id<"creatorContracts">;
};

type VideoContestOptions = FounderInfoOptions & {
  creatorName: string;
  videoTitle: string;
  videoUrl: string;
  platform: string;
  originalRejectionReason: string;
  contestReason: string;
  contractId: Id<"creatorContracts">;
};

const LOGO_URL = "https://creatorgrid.io/assets/logo-iS7VNwFv.png";

/**
 * New Application Template
 */
export function NewApplicationEmail({
  campaignName,
  campaignId,
  creatorName,
  message,
  links,
  creatorStats,
}: ApplicationNotificationOptions) {
  return (
    <Html>
      <Head />
      <Preview>New Creator Application for {campaignName}</Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            {creatorName ?? "A new creator"} has applied to create content for{" "}
            {campaignName}.
          </Text>

          {creatorStats && creatorStats.length > 0 && (
            <>
              <Text
                style={{
                  fontSize: "16px",
                  lineHeight: "26px",
                  fontWeight: "bold",
                }}
              >
                Creator Statistics:
              </Text>
              <Section
                style={{
                  margin: "20px 0",
                  padding: "20px",
                  backgroundColor: "#f8f9fa",
                  borderRadius: "5px",
                }}
              >
                {creatorStats.map((stat, index) => (
                  <Text key={index} style={{ margin: "5px 0" }}>
                    • {stat.platform}: @{stat.handle} -{" "}
                    {stat.followers.toLocaleString()} followers, {stat.posts}{" "}
                    posts
                  </Text>
                ))}
              </Section>
            </>
          )}

          {message && (
            <>
              <Text
                style={{
                  fontSize: "16px",
                  lineHeight: "26px",
                  fontWeight: "bold",
                }}
              >
                Message from Creator:
              </Text>
              <Text
                style={{
                  fontSize: "16px",
                  lineHeight: "26px",
                  fontStyle: "italic",
                }}
              >
                "{message}"
              </Text>
            </>
          )}

          {links && links.length > 0 && (
            <>
              <Text
                style={{
                  fontSize: "16px",
                  lineHeight: "26px",
                  fontWeight: "bold",
                }}
              >
                Sample Content:
              </Text>
              {links.map((link, index) => (
                <Text key={index} style={{ margin: "5px 0" }}>
                  • <Link href={link}>{link}</Link>
                </Text>
              ))}
            </>
          )}

          <Button
            href={`${SITE_URL}/dashboard/partnerships?campaignId=${campaignId}`}
            style={{
              backgroundColor: "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "20px 0",
            }}
          >
            Review Application
          </Button>
          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Contract Status Update Template
 */
export function ContractStatusUpdateEmail({
  appName,
  creatorName,
  startDate,
  endDate,
  requiredVideos,
  flatFee,
  cpmRate,
  currency,
  status,
}: ContractStatusOptions) {
  const formatDate = (timestamp: number) =>
    new Date(timestamp).toLocaleDateString();
  const currencySymbol =
    currency === "usd" ? "$" : currency === "eur" ? "€" : "£";

  return (
    <Html>
      <Head />
      <Preview>
        Partnership Contract {status === "approved" ? "Approved" : "Rejected"}{" "}
        by {creatorName}
      </Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            {creatorName} has {status === "approved" ? "approved" : "rejected"}{" "}
            the partnership contract for {appName}.
          </Text>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#f8f9fa",
              borderRadius: "5px",
            }}
          >
            <Text style={{ margin: "5px 0" }}>
              • Contract Period: {formatDate(startDate)} - {formatDate(endDate)}
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • Required Videos: {requiredVideos.count}{" "}
              {Math.abs(
                (endDate - startDate) / (1000 * 60 * 60 * 24) -
                  requiredVideos.duration,
              ) <= 1
                ? "for the duration of the contract"
                : `every ${requiredVideos.duration} days`}
            </Text>
            <Text
              style={{
                margin: "5px 0 15px 20px",
                fontSize: "12px",
                color: "#666",
              }}
            >
              Note: This is the total number of videos that need to be published
              across all platforms.
            </Text>
            {flatFee?.perVideo && (
              <Text style={{ margin: "5px 0" }}>
                • Flat Fee per Video: {currencySymbol}
                {flatFee.perVideo}
              </Text>
            )}
            {flatFee?.timePeriod && (
              <Text style={{ margin: "5px 0" }}>
                •{" "}
                {Math.abs(
                  (endDate - startDate) / (1000 * 60 * 60 * 24) -
                    flatFee.timePeriod.days,
                ) <= 1
                  ? `One Time Payment: ${currencySymbol}${flatFee.timePeriod.amount}`
                  : `Flat Fee per ${flatFee.timePeriod.days} days: ${currencySymbol}${flatFee.timePeriod.amount}`}
              </Text>
            )}
            {cpmRate?.type === "totalViews" && (
              <Text style={{ margin: "5px 0" }}>
                • CPM Rate: {currencySymbol}
                {cpmRate.rate} for total organic views across all videos,
                kicking in after {cpmRate.threshold} views
                {cpmRate.cutoffPeriod && (
                  <span>
                    {" "}
                    (calculated {cpmRate.cutoffPeriod} days after contract ends)
                  </span>
                )}
              </Text>
            )}
            {cpmRate?.type === "perVideo" && (
              <Text style={{ margin: "5px 0" }}>
                • CPM Rate: {currencySymbol}
                {cpmRate.rate} for each video, kicking in after{" "}
                {cpmRate.threshold} views
                {cpmRate.cutoffPeriod && (
                  <span>
                    {" "}
                    (calculated {cpmRate.cutoffPeriod} days after video is
                    posted)
                  </span>
                )}
              </Text>
            )}
            {cpmRate?.maxPayout && (
              <Text style={{ margin: "5px 0" }}>
                • Maximum Payout (
                {cpmRate.type === "totalViews" ? "total views" : "per video"}):{" "}
                {currencySymbol}
                {cpmRate.maxPayout}
              </Text>
            )}
          </Section>

          <Button
            href={`${SITE_URL}/dashboard/partnerships`}
            style={{
              backgroundColor: "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "20px 0",
            }}
          >
            View Partnership Details
          </Button>
          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * New Video Submission Template
 */
export function NewVideoSubmissionEmail({
  appName,
  creatorName,
  videoTitle,
  videoUrl,
  platform,
}: VideoSubmissionOptions) {
  return (
    <Html>
      <Head />
      <Preview>New Video Submission from {creatorName}</Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            {creatorName} has submitted a new video for {appName}.
          </Text>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#f8f9fa",
              borderRadius: "5px",
            }}
          >
            <Text style={{ margin: "5px 0" }}>• Title: {videoTitle}</Text>
            <Text style={{ margin: "5px 0" }}>• Platform: {platform}</Text>
            <Text style={{ margin: "5px 0" }}>
              • Video Link: <Link href={videoUrl}>{videoUrl}</Link>
            </Text>
          </Section>

          <Button
            href={videoUrl}
            style={{
              backgroundColor: "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "20px 0",
            }}
          >
            Watch Video
          </Button>
          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Creator Invitation Template
 */
export function CreatorInviteEmail({
  appName,
  creatorName,
  founderName,
  customMessage,
  appDescription,
  inviteId,
  contractTerms,
  isChallengeCampaign = false,
  challengeCpmReward,
  validationRequirements,
}: CreatorInviteOptions) {
  const formatDate = (timestamp: number) =>
    new Date(timestamp).toLocaleDateString();
  const currencySymbol =
    contractTerms.currency === "usd"
      ? "$"
      : contractTerms.currency === "eur"
        ? "€"
        : "£";

  return (
    <Html>
      <Head />
      <Preview>
        {isChallengeCampaign
          ? `Challenge Campaign Invitation from ${appName}`
          : `Partnership Invitation from ${appName}`}
      </Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Hello{creatorName ? ` ${creatorName}` : ""},
          </Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            I'm {founderName} from {appName}, and I'd like to invite you to
            {isChallengeCampaign
              ? " participate in our challenge campaign"
              : " partner with us as a content creator"}
            .
          </Text>

          {appDescription && (
            <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
              About {appName}: {appDescription}
            </Text>
          )}

          {isChallengeCampaign ? (
            <>
              <Text
                style={{
                  fontSize: "16px",
                  lineHeight: "26px",
                  fontWeight: "bold",
                  marginTop: "20px",
                }}
              >
                Challenge Campaign Details:
              </Text>
              <Section
                style={{
                  margin: "20px 0",
                  padding: "20px",
                  backgroundColor: "#e8f5e8",
                  borderRadius: "5px",
                  border: "1px solid #4ade80",
                }}
              >
                <Text style={{ margin: "5px 0", fontWeight: "bold" }}>
                  🎯 Open Challenge Format
                </Text>
                <Text style={{ margin: "10px 0" }}>
                  • <strong>CPM Reward:</strong> {currencySymbol}
                  {challengeCpmReward?.toFixed(2) || "0.00"} per 1,000 views
                </Text>
                <Text style={{ margin: "10px 0" }}>
                  • <strong>How it works:</strong> Post as much content as you
                  want! Each post gets paid based on actual views received.
                </Text>
                <Text style={{ margin: "10px 0" }}>
                  • <strong>Duration:</strong>{" "}
                  {formatDate(contractTerms.startDate)} -{" "}
                  {formatDate(contractTerms.endDate)}
                </Text>
                {validationRequirements && (
                  <Text style={{ margin: "10px 0" }}>
                    • <strong>Post Requirements:</strong>{" "}
                    {validationRequirements}
                  </Text>
                )}
                <Text style={{ margin: "10px 0" }}>
                  • <strong>Payment:</strong> Automatic based on verified views
                  - no minimum requirements!
                </Text>
              </Section>

              <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
                This is a <strong>challenge campaign</strong> - you can start
                posting immediately after accepting and earn money based on your
                content's performance. No contracts, no complicated terms, just
                create and get paid!
              </Text>
            </>
          ) : (
            <>
              <Text
                style={{
                  fontSize: "16px",
                  lineHeight: "26px",
                  fontWeight: "bold",
                  marginTop: "20px",
                }}
              >
                Partnership Terms:
              </Text>
              <Section
                style={{
                  margin: "20px 0",
                  padding: "20px",
                  backgroundColor: "#f8f9fa",
                  borderRadius: "5px",
                }}
              >
                <Text style={{ margin: "5px 0" }}>
                  • Contract Period: {formatDate(contractTerms.startDate)} -{" "}
                  {formatDate(contractTerms.endDate)}
                </Text>
                {contractTerms.requiredVideos.count > 0 && (
                  <Text style={{ margin: "5px 0" }}>
                    • Required Videos: {contractTerms.requiredVideos.count}{" "}
                    {Math.abs(
                      (contractTerms.endDate - contractTerms.startDate) /
                        (1000 * 60 * 60 * 24) -
                        contractTerms.requiredVideos.duration,
                    ) <= 1
                      ? "for the duration of the contract"
                      : `every ${contractTerms.requiredVideos.duration} days`}
                  </Text>
                )}
                {contractTerms.requiredVideos.count > 0 && (
                  <Text
                    style={{
                      margin: "5px 0 15px 20px",
                      fontSize: "12px",
                      color: "#666",
                    }}
                  >
                    Note: This is the total number of videos that need to be
                    published across all platforms.
                  </Text>
                )}
                {contractTerms.flatFee?.perVideo && (
                  <Text style={{ margin: "5px 0" }}>
                    • Flat Fee per Video: {currencySymbol}
                    {contractTerms.flatFee.perVideo}
                  </Text>
                )}
                {contractTerms.flatFee?.timePeriod && (
                  <Text style={{ margin: "5px 0" }}>
                    •{" "}
                    {Math.abs(
                      (contractTerms.endDate - contractTerms.startDate) /
                        (1000 * 60 * 60 * 24) -
                        contractTerms.flatFee.timePeriod.days,
                    ) <= 1
                      ? `One Time Payment: ${currencySymbol}${contractTerms.flatFee.timePeriod.amount}`
                      : `Flat Fee per ${contractTerms.flatFee.timePeriod.days} days: ${currencySymbol}${contractTerms.flatFee.timePeriod.amount}`}
                  </Text>
                )}
                {contractTerms.cpmRate?.type === "totalViews" && (
                  <Text style={{ margin: "5px 0" }}>
                    • CPM Rate: {currencySymbol}
                    {contractTerms.cpmRate.rate} for total organic views across
                    all videos, kicking in after{" "}
                    {contractTerms.cpmRate.threshold} views
                    {contractTerms.cpmRate.cutoffPeriod && (
                      <span>
                        {" "}
                        (calculated {contractTerms.cpmRate.cutoffPeriod} days
                        after contract ends)
                      </span>
                    )}
                  </Text>
                )}
                {contractTerms.cpmRate?.type === "perVideo" && (
                  <Text style={{ margin: "5px 0" }}>
                    • CPM Rate: {currencySymbol}
                    {contractTerms.cpmRate.rate} for each video, kicking in
                    after {contractTerms.cpmRate.threshold} views
                    {contractTerms.cpmRate.cutoffPeriod && (
                      <span>
                        {" "}
                        (calculated {contractTerms.cpmRate.cutoffPeriod} days
                        after video is posted)
                      </span>
                    )}
                  </Text>
                )}
                {contractTerms.cpmRate?.maxPayout && (
                  <Text style={{ margin: "5px 0" }}>
                    • Maximum Payout (
                    {contractTerms.cpmRate.type === "totalViews"
                      ? "total views"
                      : "per video"}
                    ): {currencySymbol}
                    {contractTerms.cpmRate.maxPayout}
                  </Text>
                )}
              </Section>
            </>
          )}

          {customMessage && (
            <Text
              style={{ fontSize: "16px", lineHeight: "26px", margin: "20px 0" }}
            >
              {customMessage}
            </Text>
          )}

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            {isChallengeCampaign
              ? "Ready to start earning? Click below to join the challenge!"
              : "If you're interested in this partnership opportunity, please click the button below to review and accept the terms."}
          </Text>

          <Button
            href={
              inviteId
                ? `${SITE_URL}/creator-invites/${inviteId}`
                : `${SITE_URL}/partnerships/review`
            }
            style={{
              backgroundColor: isChallengeCampaign ? "#16a34a" : "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "20px 0",
            }}
          >
            {isChallengeCampaign
              ? "Join Challenge"
              : "Review Partnership Terms"}
          </Button>

          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Chat Notification Template
 */
export function ChatNotificationEmail({
  appName,
  creatorName,
  message,
  hasMedia,
  contractId,
}: ChatNotificationOptions) {
  return (
    <Html>
      <Head />
      <Preview>New message from {creatorName}</Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            You have received a new message from {creatorName} regarding{" "}
            {appName}.
          </Text>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#f8f9fa",
              borderRadius: "5px",
            }}
          >
            <Text style={{ margin: "5px 0", fontStyle: "italic" }}>
              "{message}"
            </Text>
            {hasMedia && (
              <Text style={{ margin: "5px 0", color: "#666" }}>
                [This message includes media attachments]
              </Text>
            )}
          </Section>

          <Button
            href={`${SITE_URL}/partnerships/${contractId}`}
            style={{
              backgroundColor: "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "20px 0",
            }}
          >
            View Message
          </Button>

          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Team Member Invitation Template
 */
export function TeamInviteEmail({
  appName,
  inviteId,
  inviteeName,
  inviterName,
  customMessage,
  role,
}: TeamInviteOptions) {
  return (
    <Html>
      <Head />
      <Preview>Invitation to join {appName} as a Team Member</Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Hello{inviteeName ? ` ${inviteeName}` : ""},
          </Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            {inviterName} has invited you to join {appName} as a
            {role ? ` ${role}` : " team member"}.
          </Text>

          {customMessage && (
            <Section
              style={{
                margin: "20px 0",
                padding: "20px",
                backgroundColor: "#f8f9fa",
                borderRadius: "5px",
              }}
            >
              <Text style={{ margin: "5px 0", fontStyle: "italic" }}>
                "{customMessage}"
              </Text>
            </Section>
          )}

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Click the button below to accept the invitation and join the team.
          </Text>

          <Button
            href={`${SITE_URL}/invites/${inviteId}`}
            style={{
              backgroundColor: "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "20px 0",
            }}
          >
            Accept Invitation
          </Button>

          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Video Submission for Review Template
 */
export function VideoSubmissionForReviewEmail({
  appName,
  creatorName,
  projectTitle,
  contractId,
  projectId,
  versionId,
  submissionMessage,
}: VideoSubmissionForReviewOptions) {
  return (
    <Html>
      <Head />
      <Preview>
        Video Review Required: "{projectTitle}" from {creatorName}
      </Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            {creatorName} has submitted a new video for review for {appName}: "
            {projectTitle}
            ".
          </Text>

          {submissionMessage && (
            <Section
              style={{
                margin: "20px 0",
                padding: "20px",
                backgroundColor: "#f8f9fa",
                borderRadius: "5px",
              }}
            >
              <Text style={{ fontWeight: "bold", margin: "0 0 10px 0" }}>
                Message from {creatorName}:
              </Text>
              <Text style={{ margin: "5px 0", fontStyle: "italic" }}>
                "{submissionMessage}"
              </Text>
            </Section>
          )}

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Please review the video and provide feedback to help the creator
            improve their content.
          </Text>

          <Button
            href={`${SITE_URL}/partnerships/${contractId}?tab=videos&projectId=${projectId}&versionId=${versionId}`}
            style={{
              backgroundColor: "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "20px 0",
            }}
          >
            Review Video
          </Button>

          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Contract Completion Template for Founders
 */
export function ContractCompletionEmail({
  appName,
  creatorName,
  cutoffPeriod,
}: ContractCompletionOptions) {
  return (
    <Html>
      <Head />
      <Preview>
        Contract with {creatorName} has ended - {appName}
      </Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            The partnership contract with {creatorName} for {appName} has
            officially ended. The collaboration period has been completed.
          </Text>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#f8f9fa",
              borderRadius: "5px",
            }}
          >
            <Text style={{ fontWeight: "bold", margin: "0 0 10px 0" }}>
              📋 Next Steps:
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • Review the full partnership performance and analytics in your
              dashboard.
            </Text>
            {cutoffPeriod ? (
              <Text style={{ margin: "5px 0" }}>
                • Final earnings are being calculated over a {cutoffPeriod}-day
                cutoff period to account for videos posted near the contract end
              </Text>
            ) : null}
            <Text style={{ margin: "5px 0" }}>
              • The creator will be notified to submit their invoice once{" "}
              {cutoffPeriod ? "the cutoff period ends" : "as soon as possible"}
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • You'll receive an email notification when the creator submits
              their invoice
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • You can then process the payment through the payouts page.
            </Text>
          </Section>

          <Button
            href={`${SITE_URL}/dashboard/partnerships`}
            style={{
              backgroundColor: "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "20px 0",
            }}
          >
            View Dashboard
          </Button>

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Thank you for using our platform for your creator partnerships.
          </Text>

          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Invoice Upload Template for Founders
 */
export function InvoiceUploadEmail({
  appName,
  creatorName,
  campaignName,
  contractId,
}: InvoiceUploadOptions) {
  return (
    <Html>
      <Head />
      <Preview>
        {creatorName} has uploaded their invoice and is ready for payment
      </Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Great news! {creatorName} has uploaded their invoice for the{" "}
            {campaignName} partnership with {appName} and is ready to receive
            payment.
          </Text>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#f8f9fa",
              borderRadius: "5px",
            }}
          >
            <Text style={{ fontWeight: "bold", margin: "0 0 10px 0" }}>
              💰 Payment Ready:
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • Review the uploaded invoice and contract earnings
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • Process payment according to your agreed terms
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • Upload payment receipt to complete the partnership
            </Text>
          </Section>

          <Button
            href={`${SITE_URL}/partnerships/${contractId}`}
            style={{
              backgroundColor: "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "20px 0",
            }}
          >
            Process Payment
          </Button>

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Click the button above to review the invoice and process the
            payment.
          </Text>

          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export function ContractFullySignedFounderEmail({
  appName,
  creatorName,
  contractId,
}: ContractFullySignedFounderOptions) {
  return (
    <Html>
      <Head />
      <Preview>Contract with {creatorName} has been fully signed!</Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Great news! Your formal contract with {creatorName} for {appName}{" "}
            has been fully signed by all parties.
          </Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            {creatorName} can now begin creating content under this partnership.
            The signed contract document is available in your dashboard.
          </Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            You can now track their progress and provide feedback through your
            partnership dashboard.
          </Text>
          <Button
            href={`${SITE_URL}/partnerships/${contractId}`}
            style={{
              backgroundColor: "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "10px 0",
            }}
          >
            View Contract
          </Button>
          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Creator Joined Campaign Template for Founders
 */
export function CreatorJoinedCampaignEmail({
  appName,
  creatorName,
  campaignName,
  contractId,
}: CreatorJoinedCampaignOptions) {
  return (
    <Html>
      <Head />
      <Preview>
        🎉 {creatorName} joined your {campaignName} campaign!
      </Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Great news! <strong>{creatorName}</strong> has joined your{" "}
            <strong>{campaignName}</strong> campaign for {appName}.
          </Text>

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            You can now track their progress, provide feedback, and manage the
            partnership through your dashboard.
          </Text>

          <Button
            href={`${SITE_URL}/partnerships/${contractId}`}
            style={{
              backgroundColor: "#16a34a",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "12px 24px",
              textDecoration: "none",
              margin: "20px 0",
              fontWeight: "bold",
            }}
          >
            View Partnership
          </Button>

          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Video Rejection Template
 */
export function VideoRejectionEmail({
  appName,
  creatorName,
  videoTitle,
  videoUrl,
  platform,
  rejectionReason,
  contractId,
}: VideoRejectionOptions) {
  return (
    <Html>
      <Head />
      <Preview>
        Video Rejected: "{videoTitle}" from {creatorName}
      </Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            A video submitted by {creatorName} for {appName} has been rejected
            by our AI review system.
          </Text>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#f8f9fa",
              borderRadius: "5px",
            }}
          >
            <Text style={{ margin: "5px 0", fontWeight: "bold" }}>
              Video Details:
            </Text>
            <Text style={{ margin: "5px 0" }}>• Title: {videoTitle}</Text>
            <Text style={{ margin: "5px 0" }}>• Platform: {platform}</Text>
            <Text style={{ margin: "5px 0" }}>
              • Video Link: <Link href={videoUrl}>{videoUrl}</Link>
            </Text>
          </Section>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#fee2e2",
              borderRadius: "5px",
              border: "1px solid #fca5a5",
            }}
          >
            <Text
              style={{ margin: "5px 0", fontWeight: "bold", color: "#dc2626" }}
            >
              Rejection Reason:
            </Text>
            <Text style={{ margin: "5px 0", color: "#dc2626" }}>
              {rejectionReason}
            </Text>
          </Section>

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            The creator can contest this decision if they believe the video
            meets the requirements. If contested, you'll receive a notification
            to review the video manually.
          </Text>

          <Button
            href={`${SITE_URL}/partnerships/${contractId}`}
            style={{
              backgroundColor: "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "20px 0",
            }}
          >
            View Partnership
          </Button>

          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Video Contest Template
 */
export function VideoContestEmail({
  appName,
  creatorName,
  videoTitle,
  videoUrl,
  platform,
  originalRejectionReason,
  contestReason,
  contractId,
}: VideoContestOptions) {
  return (
    <Html>
      <Head />
      <Preview>
        Video Contest: "{videoTitle}" from {creatorName}
      </Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img src={LOGO_URL} width="40" height="37" alt="" />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            {creatorName} has contested the AI rejection of their video for{" "}
            {appName}. Manual review is now required.
          </Text>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#f8f9fa",
              borderRadius: "5px",
            }}
          >
            <Text style={{ margin: "5px 0", fontWeight: "bold" }}>
              Video Details:
            </Text>
            <Text style={{ margin: "5px 0" }}>• Title: {videoTitle}</Text>
            <Text style={{ margin: "5px 0" }}>• Platform: {platform}</Text>
            <Text style={{ margin: "5px 0" }}>
              • Video Link: <Link href={videoUrl}>{videoUrl}</Link>
            </Text>
          </Section>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#fee2e2",
              borderRadius: "5px",
              border: "1px solid #fca5a5",
            }}
          >
            <Text
              style={{ margin: "5px 0", fontWeight: "bold", color: "#dc2626" }}
            >
              Original AI Rejection Reason:
            </Text>
            <Text style={{ margin: "5px 0", color: "#dc2626" }}>
              {originalRejectionReason}
            </Text>
          </Section>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#fef3c7",
              borderRadius: "5px",
              border: "1px solid #fbbf24",
            }}
          >
            <Text
              style={{ margin: "5px 0", fontWeight: "bold", color: "#d97706" }}
            >
              Creator's Contest Reason:
            </Text>
            <Text style={{ margin: "5px 0", color: "#d97706" }}>
              {contestReason}
            </Text>
          </Section>

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Please review the video and the creator's reasoning to make a final
            decision. You can approve or reject the video with your own
            feedback.
          </Text>

          <Button
            href={`${SITE_URL}/partnerships/${contractId}`}
            style={{
              backgroundColor: "#000000",
              borderRadius: "5px",
              color: "#ffffff",
              display: "inline-block",
              padding: "10px 20px",
              textDecoration: "none",
              margin: "20px 0",
            }}
          >
            Review Video
          </Button>

          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ color: "#8898aa", fontSize: "12px" }}>
            © {new Date().getFullYear()} {SITE_URL}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/**
 * Renders
 */
export function renderNewApplicationEmail(
  args: ApplicationNotificationOptions,
) {
  return render(<NewApplicationEmail {...args} />);
}

export function renderContractStatusUpdateEmail(args: ContractStatusOptions) {
  return render(<ContractStatusUpdateEmail {...args} />);
}

export function renderNewVideoSubmissionEmail(args: VideoSubmissionOptions) {
  return render(<NewVideoSubmissionEmail {...args} />);
}

export function renderCreatorInviteEmail(args: CreatorInviteOptions) {
  return render(<CreatorInviteEmail {...args} />);
}

export function renderChatNotificationEmail(args: ChatNotificationOptions) {
  return render(<ChatNotificationEmail {...args} />);
}

export function renderTeamInviteEmail(args: TeamInviteOptions) {
  return render(<TeamInviteEmail {...args} />);
}

export function renderVideoSubmissionForReviewEmail(
  args: VideoSubmissionForReviewOptions,
) {
  return render(<VideoSubmissionForReviewEmail {...args} />);
}

export function renderContractCompletionEmail(args: ContractCompletionOptions) {
  return render(<ContractCompletionEmail {...args} />);
}

export function renderInvoiceUploadEmail(args: InvoiceUploadOptions) {
  return render(<InvoiceUploadEmail {...args} />);
}

export function renderContractFullySignedFounderEmail(
  args: ContractFullySignedFounderOptions,
) {
  return render(<ContractFullySignedFounderEmail {...args} />);
}

export function renderCreatorJoinedCampaignEmail(
  args: CreatorJoinedCampaignOptions,
) {
  return render(<CreatorJoinedCampaignEmail {...args} />);
}

export function renderVideoRejectionEmail(args: VideoRejectionOptions) {
  return render(<VideoRejectionEmail {...args} />);
}

export function renderVideoContestEmail(args: VideoContestOptions) {
  return render(<VideoContestEmail {...args} />);
}

/**
 * Senders - These functions are now Convex actions that can be called from other Convex functions
 */
export const sendNewApplicationEmail = internalAction({
  args: {
    campaignName: v.string(),
    campaignId: v.id("campaigns"),
    founderName: v.optional(v.string()),
    creatorName: v.string(),
    message: v.optional(v.string()),
    links: v.optional(v.array(v.string())),
    creatorStats: v.optional(
      v.array(
        v.object({
          platform: v.string(),
          handle: v.string(),
          followers: v.number(),
          posts: v.number(),
        }),
      ),
    ),
    founderEmails: v.array(v.string()),
  },
  handler: async (_, args) => {
    const { founderEmails, founderName, ...emailArgs } = args;
    const html = renderNewApplicationEmail(emailArgs);
    for (const email of founderEmails) {
      await sendEmail({
        to: email,
        subject: `New Creator Application for ${args.campaignName}`,
        html,
      });
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
    }
  },
});

export const sendContractStatusUpdateEmail = internalAction({
  args: {
    appName: v.string(),
    founderName: v.optional(v.string()),
    creatorName: v.string(),
    startDate: v.number(),
    endDate: v.number(),
    requiredVideos: v.object({
      count: v.number(),
      duration: v.number(), // in days
    }),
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
          threshold: v.number(),
          rate: v.number(),
          maxPayout: v.optional(v.number()),
          cutoffPeriod: v.number(),
        }),
        v.object({
          type: v.literal("perVideo"),
          threshold: v.number(),
          rate: v.number(),
          maxPayout: v.optional(v.number()),
          cutoffPeriod: v.number(),
        }),
      ),
    ),
    currency: currencyValidator,
    status: v.union(v.literal("approved"), v.literal("rejected")),
    founderEmails: v.array(v.string()),
  },
  handler: async (_, args) => {
    const { founderEmails, ...emailArgs } = args;
    const html = renderContractStatusUpdateEmail(emailArgs);
    for (const email of founderEmails) {
      await sendEmail({
        to: email,
        subject: `Partnership Contract ${args.status === "approved" ? "Approved" : "Rejected"} by ${args.creatorName}`,
        html,
      });
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
    }
  },
});

export const sendNewVideoSubmissionEmail = internalAction({
  args: {
    appName: v.string(),
    founderName: v.optional(v.string()),
    creatorName: v.string(),
    videoTitle: v.string(),
    videoUrl: v.string(),
    platform: v.string(),
    founderEmails: v.array(v.string()),
  },
  handler: async (_, args) => {
    const { founderEmails, ...emailArgs } = args;
    const html = renderNewVideoSubmissionEmail(emailArgs);
    for (const email of founderEmails) {
      await sendEmail({
        to: email,
        subject: `New Video Submission from ${args.creatorName}`,
        html,
      });
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
    }
  },
});

export const sendCreatorInviteEmail = internalAction({
  args: {
    appName: v.string(),
    creatorEmail: v.string(),
    creatorName: v.optional(v.string()),
    founderName: v.string(),
    customMessage: v.optional(v.string()),
    appDescription: v.optional(v.string()),
    inviteId: v.optional(v.id("creatorInvites")),
    contractTerms: v.object({
      startDate: v.number(),
      endDate: v.number(),
      requiredVideos: v.object({
        count: v.number(),
        duration: v.number(), // in days
      }),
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
            threshold: v.number(),
            rate: v.number(),
            maxPayout: v.optional(v.number()),
            cutoffPeriod: v.number(),
          }),
          v.object({
            type: v.literal("perVideo"),
            threshold: v.number(),
            rate: v.number(),
            maxPayout: v.optional(v.number()),
            cutoffPeriod: v.number(),
          }),
        ),
      ),
      currency: currencyValidator,
    }),
    // Challenge campaign specific fields
    isChallengeCampaign: v.optional(v.boolean()),
    challengeCpmReward: v.optional(v.number()),
    validationRequirements: v.optional(v.string()),
  },
  handler: async (_, args) => {
    const html = renderCreatorInviteEmail(args);
    await sendEmail({
      to: args.creatorEmail,
      subject: `Invitation to Create Content for ${args.appName}`,
      html,
    });
  },
});

export const sendFounderChatNotificationEmail = internalAction({
  args: {
    appName: v.string(),
    founderName: v.optional(v.string()),
    creatorName: v.string(),
    message: v.string(),
    hasMedia: v.optional(v.boolean()),
    contractId: v.id("creatorContracts"),
    founderEmails: v.array(v.string()),
  },
  handler: async (_, args) => {
    const { founderEmails, ...emailArgs } = args;
    const html = renderChatNotificationEmail(emailArgs);
    for (const email of founderEmails) {
      await sendEmail({
        to: email,
        subject: `New message from ${args.creatorName} - ${args.appName}`,
        html,
      });
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
    }
  },
});

export const sendTeamInviteEmail = internalAction({
  args: {
    appName: v.string(),
    inviteId: v.id("appFounderInvites"),
    inviteeEmail: v.string(),
    inviteeName: v.optional(v.string()),
    inviterName: v.string(),
    customMessage: v.optional(v.string()),
    role: v.optional(v.string()),
  },
  handler: async (_, args) => {
    const html = renderTeamInviteEmail(args);
    await sendEmail({
      to: args.inviteeEmail,
      subject: `Join ${args.appName} as a Team Member`,
      html,
    });
  },
});

export const sendVideoSubmissionForReviewEmail = internalAction({
  args: {
    appName: v.string(),
    founderName: v.optional(v.string()),
    creatorName: v.string(),
    projectTitle: v.string(),
    contractId: v.id("creatorContracts"),
    projectId: v.id("creatorVideoProjects"),
    versionId: v.id("creatorVideoVersion"),
    submissionMessage: v.optional(v.string()),
    founderEmails: v.array(v.string()),
  },
  handler: async (_, args) => {
    const { founderEmails, ...emailArgs } = args;
    const html = renderVideoSubmissionForReviewEmail(emailArgs);
    for (const email of founderEmails) {
      await sendEmail({
        to: email,
        subject: `Video Review Required: "${args.projectTitle}" from ${args.creatorName}`,
        html,
      });
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
    }
  },
});

export const sendFounderContractCompletionEmail = internalAction({
  args: {
    appName: v.string(),
    founderName: v.optional(v.string()),
    creatorName: v.string(),
    cutoffPeriod: v.optional(v.number()),
    founderEmails: v.array(v.string()),
  },
  handler: async (_, args) => {
    const { founderEmails, ...emailArgs } = args;
    const html = renderContractCompletionEmail(emailArgs);
    for (const email of founderEmails) {
      await sendEmail({
        to: email,
        subject: `Contract with ${args.creatorName} has ended - ${args.appName}`,
        html,
      });
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
    }
  },
});

export const sendFounderInvoiceUploadEmail = internalAction({
  args: {
    appName: v.string(),
    founderName: v.optional(v.string()),
    creatorName: v.string(),
    campaignName: v.string(),
    contractId: v.id("creatorContracts"),
    founderEmails: v.array(v.string()),
  },
  handler: async (_, args) => {
    const { founderEmails, ...emailArgs } = args;
    const html = renderInvoiceUploadEmail(emailArgs);
    for (const email of founderEmails) {
      await sendEmail({
        to: email,
        subject: `Invoice uploaded by ${args.creatorName} - Payment ready`,
        html,
      });
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
    }
  },
});

export const sendCreatorJoinedCampaignEmail = internalAction({
  args: {
    appName: v.string(),
    founderName: v.optional(v.string()),
    creatorName: v.string(),
    campaignName: v.string(),
    contractId: v.id("creatorContracts"),
    founderEmails: v.array(v.string()),
  },
  handler: async (_, args) => {
    const { founderEmails, ...emailArgs } = args;
    const html = renderCreatorJoinedCampaignEmail(emailArgs);
    for (const email of founderEmails) {
      await sendEmail({
        to: email,
        subject: `🎉 ${args.creatorName} joined your ${args.campaignName} campaign!`,
        html,
      });
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
    }
  },
});

export const sendVideoRejectionEmail = internalAction({
  args: {
    appName: v.string(),
    founderName: v.optional(v.string()),
    creatorName: v.string(),
    videoTitle: v.string(),
    videoUrl: v.string(),
    platform: v.string(),
    rejectionReason: v.string(),
    contractId: v.id("creatorContracts"),
    founderEmails: v.array(v.string()),
  },
  handler: async (_, args) => {
    const { founderEmails, ...emailArgs } = args;
    const html = renderVideoRejectionEmail(emailArgs);
    for (const email of founderEmails) {
      await sendEmail({
        to: email,
        subject: `Video Rejected: "${args.videoTitle}" from ${args.creatorName}`,
        html,
      });
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
    }
  },
});

export const sendVideoContestEmail = internalAction({
  args: {
    appName: v.string(),
    founderName: v.optional(v.string()),
    creatorName: v.string(),
    videoTitle: v.string(),
    videoUrl: v.string(),
    platform: v.string(),
    originalRejectionReason: v.string(),
    contestReason: v.string(),
    contractId: v.id("creatorContracts"),
    founderEmails: v.array(v.string()),
  },
  handler: async (_, args) => {
    const { founderEmails, ...emailArgs } = args;
    const html = renderVideoContestEmail(emailArgs);
    for (const email of founderEmails) {
      await sendEmail({
        to: email,
        subject: `Video Contest: "${args.videoTitle}" from ${args.creatorName} - Manual Review Required`,
        html,
      });
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
    }
  },
});

/**
 * Generic Send Email Action
 *
 * This action can be used to send any email with custom subject and content.
 * It supports both HTML and plain text content.
 *
 * Usage example:
 * await ctx.runAction(internal.email.templates.founderEmail.sendGenericEmail, {
 *   to: "user@example.com",
 *   subject: "Your Subject Here",
 *   text: "Plain text content here",
 *   html: "<p>HTML content here</p>" // optional
 * });
 */
export const sendGenericEmail = internalAction({
  args: {
    to: v.union(v.string(), v.array(v.string())),
    subject: v.string(),
    text: v.optional(v.string()),
    html: v.optional(v.string()),
    attachments: v.optional(
      v.array(
        v.object({
          filename: v.string(),
          content: v.string(), // base64 encoded content
          contentType: v.string(),
        }),
      ),
    ),
  },
  handler: async (_, args) => {
    const { to, subject, text, html, attachments } = args;

    // If no HTML is provided but text is provided, create simple HTML from text
    const emailHtml =
      html ||
      (text
        ? `<p style="white-space: pre-wrap;">${text.replace(/\n/g, "<br>")}</p>`
        : "");

    // Handle both single email and array of emails
    const emailList = Array.isArray(to) ? to : [to];

    for (const email of emailList) {
      await sendEmail({
        to: email,
        subject,
        html: emailHtml,
        text,
        attachments,
      });

      // Add delay between emails to avoid rate limiting
      if (emailList.length > 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1 second
      }
    }
  },
});
