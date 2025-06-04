import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from "@react-email/components";

import { Id } from "@cvx/_generated/dataModel";
import { SITE_URL } from "@cvx/env";
import { internalAction } from "@cvx/_generated/server";
/* eslint-disable react-refresh/only-export-components */
import { render } from "@react-email/render";
import { sendEmail } from "@cvx/email";
import { v } from "convex/values";

type CreatorEmailOptions = {
  email: string;
  appName: string;
};

type ApplicationEmailOptions = CreatorEmailOptions & {
  message?: string;
  rejectionReason?: string;
};

type PartnershipEmailOptions = CreatorEmailOptions & {
  startDate: number;
  endDate: number;
  requiredVideoCount: number;
  flatFeePerVideo?: number;
  cpm?: number;
  minimumViewsRequiredPerVideo?: number;
  maximumPaymentCapPerVideo?: number;
  currency: "usd" | "eur" | "gbp";
  cutoffPeriod?: number;
  cpmType?: "totalViews" | "perVideo";
};

type ChatNotificationOptions = CreatorEmailOptions & {
  message: string;
  hasMedia?: boolean;
};

type VideoStatusUpdateOptions = CreatorEmailOptions & {
  projectTitle: string;
  status: "approved" | "needs_revision";
  founderMessage?: string;
  contractId: Id<"creatorContracts">;
  projectId: Id<"creatorVideoProjects">;
  versionId: Id<"creatorVideoVersion">;
};

type PartnershipTerminationOptions = CreatorEmailOptions & {
  founderMessage?: string;
  terminationReason?: string;
};

/**
 * Application Templates
 */
export function ApplicationApprovedEmail({
  appName,
  message,
}: ApplicationEmailOptions) {
  return (
    <Html>
      <Head />
      <Preview>Your application for {appName} has been approved!</Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img
            src={`https://odyssey.life/assets/logo-iS7VNwFv.png`}
            width="40"
            height="37"
            alt=""
          />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Great news! Your application to create content for {appName} has
            been approved.
            {message && (
              <>
                <br />
                <br />
                Message from the team: {message}
              </>
            )}
          </Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Please review and sign the partnership contract to begin creating
            content.
          </Text>
          <Button
            href={`${SITE_URL}/dashboard/partnerships`}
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

export function ApplicationRejectedEmail({
  appName,
  rejectionReason,
}: ApplicationEmailOptions) {
  return (
    <Html>
      <Head />
      <Preview>Update on your {appName} application</Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img
            src={`https://odyssey.life/assets/logo-iS7VNwFv.png`}
            width="40"
            height="37"
            alt=""
          />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Thank you for your interest in creating content for {appName}. After
            careful review, we regret to inform you that your application was
            not selected at this time.
            {rejectionReason && (
              <>
                <br />
                <br />
                Feedback from the team: {rejectionReason ?? "N/A"}
              </>
            )}
          </Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            We encourage you to explore other partnership opportunities on our
            platform.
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
 * Partnership Templates
 */
export function PartnershipContractEmail({
  appName,
  startDate,
  endDate,
  requiredVideoCount,
  flatFeePerVideo,
  cpm,
  minimumViewsRequiredPerVideo,
  maximumPaymentCapPerVideo,
  currency,
  cutoffPeriod,
  cpmType = "perVideo",
}: PartnershipEmailOptions) {
  const formatDate = (timestamp: number) =>
    new Date(timestamp).toLocaleDateString();
  const currencySymbol = currency === "usd" ? "$" : "€";

  return (
    <Html>
      <Head />
      <Preview>New Partnership Contract with {appName}</Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img
            src={`https://odyssey.life/assets/logo-iS7VNwFv.png`}
            width="40"
            height="37"
            alt=""
          />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            A new partnership contract has been created for you with {appName}.
            Here are the key details:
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
              • Required Videos : {requiredVideoCount}
            </Text>
            {flatFeePerVideo && (
              <Text style={{ margin: "5px 0" }}>
                • Flat Fee per Video: {currencySymbol}
                {flatFeePerVideo}
              </Text>
            )}
            {cpm && (
              <Text style={{ margin: "5px 0" }}>
                • CPM Rate: {currencySymbol}
                {cpm}
                {cpmType === "totalViews" &&
                  " for total views across all videos"}
                {cpmType === "perVideo" && " per video"}
                {cutoffPeriod && (
                  <span>
                    {" "}
                    (calculated {cutoffPeriod} days after{" "}
                    {cpmType === "totalViews"
                      ? "contract ends"
                      : "video is posted"}
                    )
                  </span>
                )}
              </Text>
            )}
            {minimumViewsRequiredPerVideo && (
              <Text style={{ margin: "5px 0" }}>
                • Minimum Views Required
                {cpmType === "totalViews" ? " (Total)" : " Per Video"}:{" "}
                {minimumViewsRequiredPerVideo}
              </Text>
            )}
            {maximumPaymentCapPerVideo && (
              <Text style={{ margin: "5px 0" }}>
                • Maximum Payment Cap
                {cpmType === "totalViews" ? " (Total)" : " Per Video"}:{" "}
                {currencySymbol}
                {maximumPaymentCapPerVideo}
              </Text>
            )}
          </Section>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Please review and sign the contract to begin the partnership.
          </Text>
          <Button
            href={`${SITE_URL}/dashboard/partnerships`}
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
            Review Contract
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
  message,
  hasMedia,
}: ChatNotificationOptions) {
  return (
    <Html>
      <Head />
      <Preview>New message from {appName}</Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img
            src={`https://odyssey.life/assets/logo-iS7VNwFv.png`}
            width="40"
            height="37"
            alt=""
          />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            You have received a new message from {appName}.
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
            href={`${SITE_URL}/dashboard/messages`}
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
 * Video Status Update Template
 */
export function VideoStatusUpdateEmail({
  appName,
  projectTitle,
  status,
  founderMessage,
  contractId,
  projectId,
  versionId,
}: VideoStatusUpdateOptions) {
  return (
    <Html>
      <Head />
      <Preview>
        Video "{projectTitle}"{" "}
        {status === "approved" ? "Approved" : "Needs Revision"}
      </Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img
            src={`https://odyssey.life/assets/logo-iS7VNwFv.png`}
            width="40"
            height="37"
            alt=""
          />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Your video "{projectTitle}" for {appName} has been{" "}
            {status === "approved" ? "approved" : "marked as needing revision"}.
          </Text>

          {founderMessage && (
            <Section
              style={{
                margin: "20px 0",
                padding: "20px",
                backgroundColor: "#f8f9fa",
                borderRadius: "5px",
              }}
            >
              <Text style={{ fontWeight: "bold", margin: "0 0 10px 0" }}>
                Message from the team:
              </Text>
              <Text style={{ margin: "5px 0", fontStyle: "italic" }}>
                "{founderMessage}"
              </Text>
            </Section>
          )}

          {status === "approved" ? (
            <Text
              style={{ fontSize: "16px", lineHeight: "26px", color: "#28a745" }}
            >
              🎉 Congratulations! Your video has been approved and is now live.
            </Text>
          ) : (
            <Text
              style={{ fontSize: "16px", lineHeight: "26px", color: "#dc3545" }}
            >
              📝 Please review the feedback and submit a revised version when
              ready.
            </Text>
          )}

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
            View Project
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
 * Partnership Termination Template
 */
export function PartnershipTerminationEmail({
  appName,
  founderMessage,
  terminationReason,
}: PartnershipTerminationOptions) {
  return (
    <Html>
      <Head />
      <Preview>Partnership with {appName} has been terminated</Preview>
      <Body
        style={{
          backgroundColor: "#ffffff",
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
        }}
      >
        <Container style={{ margin: "0 auto", padding: "20px 0 48px" }}>
          <Img
            src={`https://odyssey.life/assets/logo-iS7VNwFv.png`}
            width="40"
            height="37"
            alt=""
          />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            We regret to inform you that your partnership with {appName} has
            been terminated.
          </Text>

          {terminationReason && (
            <Section
              style={{
                margin: "20px 0",
                padding: "20px",
                backgroundColor: "#f8f9fa",
                borderRadius: "5px",
              }}
            >
              <Text style={{ fontWeight: "bold", margin: "0 0 10px 0" }}>
                Reason for termination:
              </Text>
              <Text style={{ margin: "5px 0", fontStyle: "italic" }}>
                "{terminationReason}"
              </Text>
            </Section>
          )}

          {founderMessage && (
            <Section
              style={{
                margin: "20px 0",
                padding: "20px",
                backgroundColor: "#e3f2fd",
                borderRadius: "5px",
              }}
            >
              <Text style={{ fontWeight: "bold", margin: "0 0 10px 0" }}>
                Message from the team:
              </Text>
              <Text style={{ margin: "5px 0", fontStyle: "italic" }}>
                "{founderMessage}"
              </Text>
            </Section>
          )}

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Thank you for your collaboration during our partnership. We
            encourage you to explore other opportunities on our platform.
          </Text>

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
export function renderApplicationApprovedEmail(args: ApplicationEmailOptions) {
  return render(<ApplicationApprovedEmail {...args} />);
}

export function renderApplicationRejectedEmail(args: ApplicationEmailOptions) {
  return render(<ApplicationRejectedEmail {...args} />);
}

export function renderPartnershipContractEmail(args: PartnershipEmailOptions) {
  return render(<PartnershipContractEmail {...args} />);
}

export function renderChatNotificationEmail(args: ChatNotificationOptions) {
  return render(<ChatNotificationEmail {...args} />);
}

export function renderVideoStatusUpdateEmail(args: VideoStatusUpdateOptions) {
  return render(<VideoStatusUpdateEmail {...args} />);
}

export function renderPartnershipTerminationEmail(
  args: PartnershipTerminationOptions,
) {
  return render(<PartnershipTerminationEmail {...args} />);
}

/**
 * Senders
 */
export const sendApplicationApprovedEmail = internalAction({
  args: {
    email: v.string(),
    appName: v.string(),
    message: v.optional(v.string()),
  },
  handler: async (_, args) => {
    const html = renderApplicationApprovedEmail(args);
    await sendEmail({
      to: args.email,
      subject: `Your application for ${args.appName} has been approved!`,
      html,
    });
  },
});

export const sendApplicationRejectedEmail = internalAction({
  args: {
    email: v.string(),
    appName: v.string(),
    rejectionReason: v.optional(v.string()),
  },
  handler: async (_, args) => {
    const html = renderApplicationRejectedEmail(args);
    await sendEmail({
      to: args.email,
      subject: `Update on your ${args.appName} application`,
      html,
    });
  },
});

export const sendPartnershipContractEmail = internalAction({
  args: {
    email: v.string(),
    appName: v.string(),
    startDate: v.number(),
    endDate: v.number(),
    requiredVideoCount: v.number(),
    flatFeePerVideo: v.optional(v.number()),
    cpm: v.optional(v.number()),
    minimumViewsRequiredPerVideo: v.optional(v.number()),
    maximumPaymentCapPerVideo: v.optional(v.number()),
    currency: v.union(v.literal("usd"), v.literal("eur")),
    cutoffPeriod: v.optional(v.number()),
    cpmType: v.optional(
      v.union(v.literal("totalViews"), v.literal("perVideo")),
    ),
  },
  handler: async (_, args) => {
    const html = renderPartnershipContractEmail(args);
    await sendEmail({
      to: args.email,
      subject: `New Partnership Contract with ${args.appName}`,
      html,
    });
  },
});

export const sendCreatorChatNotificationEmail = internalAction({
  args: {
    email: v.string(),
    appName: v.string(),
    message: v.string(),
    hasMedia: v.optional(v.boolean()),
  },
  handler: async (_, args) => {
    const html = renderChatNotificationEmail(args);
    await sendEmail({
      to: args.email,
      subject: `New message from ${args.appName}`,
      html,
    });
  },
});

export const sendVideoStatusUpdateEmail = internalAction({
  args: {
    email: v.string(),
    appName: v.string(),
    projectTitle: v.string(),
    contractId: v.id("creatorContracts"),
    projectId: v.id("creatorVideoProjects"),
    versionId: v.id("creatorVideoVersion"),
    status: v.union(v.literal("approved"), v.literal("needs_revision")),
    founderMessage: v.optional(v.string()),
  },
  handler: async (_, args) => {
    const html = renderVideoStatusUpdateEmail(args);
    await sendEmail({
      to: args.email,
      subject: `Video "${args.projectTitle}" ${args.status === "approved" ? "Approved" : "Needs Revision"} - ${args.appName}`,
      html,
    });
  },
});

export const sendPartnershipTerminationEmail = internalAction({
  args: {
    email: v.string(),
    appName: v.string(),
    founderMessage: v.optional(v.string()),
    terminationReason: v.optional(v.string()),
  },
  handler: async (_, args) => {
    const html = renderPartnershipTerminationEmail(args);
    await sendEmail({
      to: args.email,
      subject: `Partnership with ${args.appName} has been terminated`,
      html,
    });
  },
});
