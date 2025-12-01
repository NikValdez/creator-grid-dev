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
  contractId: Id<"creatorContracts">;
};

type VideoStatusUpdateOptions = CreatorEmailOptions & {
  projectTitle: string;
  status: "approved" | "rejected" | "team_rejected" | "needs_review";
  founderMessage?: string;
  contractId: Id<"creatorContracts">;
  projectId: Id<"creatorVideoProjects">;
  versionId: Id<"creatorVideoVersion">;
};

type PartnershipTerminationOptions = CreatorEmailOptions & {
  founderMessage?: string;
  terminationReason?: string;
};

type PaymentConfirmationOptions = CreatorEmailOptions & {
  campaignName: string;
  paidAmount: number;
  currency: "usd" | "eur" | "gbp";
  contractId: Id<"creatorContracts">;
};

type ContractSigningOptions = CreatorEmailOptions & {
  contractId: Id<"creatorContracts">;
};

type ContractCompletedOptions = CreatorEmailOptions & {
  contractId: Id<"creatorContracts">;
  creatorName: string;
};

const LOGO_URL = "https://creatorgrid.io/assets/logo-iS7VNwFv.png";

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
          <Img src={LOGO_URL} width="40" height="37" alt="" />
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
          <Img src={LOGO_URL} width="40" height="37" alt="" />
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
          <Img src={LOGO_URL} width="40" height="37" alt="" />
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
            <Text
              style={{
                margin: "5px 0 15px 20px",
                fontSize: "12px",
                color: "#666",
              }}
            >
              Note: This is the total number of videos you need to publish
              across all platforms.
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
  contractId,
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
          <Img src={LOGO_URL} width="40" height="37" alt="" />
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
        {status === "approved"
          ? "Approved"
          : status === "needs_review"
            ? "Needs Review"
            : "Rejected"}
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
            src={`https://creatorgrid.io/assets/logo-iS7VNwFv.png`}
            width="40"
            height="37"
            alt=""
          />
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>Hello,</Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Your video "{projectTitle}" for {appName} has been{" "}
            {status === "approved"
              ? "approved"
              : status === "needs_review"
                ? "marked as needing review"
                : status === "rejected"
                  ? "rejected"
                  : "rejected by the team"}
            .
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
              🎉 Congratulations! Your video has been approved and is ready to
              publish.
            </Text>
          ) : status === "needs_review" ? (
            <Text
              style={{ fontSize: "16px", lineHeight: "26px", color: "#ffc107" }}
            >
              📝 Your video needs some changes. Please review the feedback and
              submit a revised version when ready.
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
          <Img src={LOGO_URL} width="40" height="37" alt="" />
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
 * Contract Completion Template
 */
export function ContractCompletionEmail({
  appName,
  cutoffPeriod,
}: CreatorEmailOptions & { cutoffPeriod?: number }) {
  return (
    <Html>
      <Head />
      <Preview>Your contract with {appName} has ended</Preview>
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
            Your partnership contract with {appName} has officially ended. Thank
            you for your collaboration and the amazing content you've created!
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
              📋 Next Steps for Payment:
            </Text>
            {cutoffPeriod ? (
              <Text style={{ margin: "5px 0" }}>
                • Your final earnings will be calculated after a {cutoffPeriod}
                -day cutoff period to account for any videos posted near the end
                of your contract
              </Text>
            ) : null}
            <Text style={{ margin: "5px 0" }}>
              {cutoffPeriod
                ? "• Once the cutoff period ends, please upload your invoice through the dashboard to receive payment"
                : "• Please review your earnings and submit an invoice through the platform to receive payment"}
            </Text>
            {cutoffPeriod ? (
              <Text style={{ margin: "5px 0" }}>
                • You'll receive a notification when it's time to submit your
                invoice
              </Text>
            ) : null}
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
            We appreciate your partnership and look forward to future
            opportunities to work together!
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
 * Invoice Reminder Template
 */
export function InvoiceReminderEmail({ appName }: CreatorEmailOptions) {
  return (
    <Html>
      <Head />
      <Preview>Time to submit your invoice for {appName}</Preview>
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
            The cutoff period for your {appName} partnership has ended and your
            final earnings have been calculated. It's now time to submit your
            invoice to receive payment.
          </Text>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#e8f5e8",
              borderRadius: "5px",
            }}
          >
            <Text style={{ fontWeight: "bold", margin: "0 0 10px 0" }}>
              💰 Ready for Payment!
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • Your final earnings are now available in your dashboard
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • Please upload your invoice to complete the payout process
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • Once submitted, the team will process your payment promptly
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
            Submit Invoice
          </Button>

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Thank you for your patience during the cutoff period. We're excited
            to complete this partnership!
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
 * Payment Confirmation Template
 */
export function PaymentConfirmationEmail({
  appName,
  campaignName,
  paidAmount,
  currency,
  contractId,
}: PaymentConfirmationOptions) {
  const currencySymbol =
    currency === "usd" ? "$" : currency === "eur" ? "€" : "£";
  const formattedAmount = `${currencySymbol}${paidAmount.toLocaleString()}`;

  return (
    <Html>
      <Head />
      <Preview>Payment Received - {campaignName} Partnership</Preview>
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
            🎉 Great news! Your payment has been successfully processed for the{" "}
            {campaignName} partnership with {appName}.
          </Text>

          <Section
            style={{
              margin: "20px 0",
              padding: "20px",
              backgroundColor: "#f0f9ff",
              borderRadius: "5px",
              borderLeft: "4px solid #0ea5e9",
            }}
          >
            <Text
              style={{
                fontWeight: "bold",
                margin: "0 0 10px 0",
                fontSize: "18px",
              }}
            >
              💰 Payment Details:
            </Text>
            <Text style={{ margin: "5px 0", fontSize: "16px" }}>
              <strong>Amount:</strong> {formattedAmount}
            </Text>
            <Text style={{ margin: "5px 0", fontSize: "16px" }}>
              <strong>Campaign:</strong> {campaignName}
            </Text>
            <Text style={{ margin: "5px 0", fontSize: "16px" }}>
              <strong>App:</strong> {appName}
            </Text>
          </Section>

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            The payment receipt and contract details are available in your
            partnership dashboard. This completes your partnership agreement
            with {appName}.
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
            View Partnership Details
          </Button>

          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Thank you for your outstanding content creation and professionalism
            throughout this partnership. We truly appreciate your creativity and
            dedication.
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
              🚀 What's Next?
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • Explore new partnership opportunities on our platform
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • Keep an eye out for future collaborations with {appName}
            </Text>
            <Text style={{ margin: "5px 0" }}>
              • Continue building your creator profile for more opportunities
            </Text>
          </Section>

          <Hr style={{ borderColor: "#cccccc", margin: "20px 0" }} />
          <Text style={{ fontSize: "14px", lineHeight: "24px" }}>
            We look forward to working with you again! Keep creating amazing
            content.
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
 * Contract Templates
 */
export function ContractReadyForSigningEmail({
  appName,
  contractId,
}: ContractSigningOptions) {
  return (
    <Html>
      <Head />
      <Preview>Your contract with {appName} is ready for signing</Preview>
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
            Great news! Your formal contract with {appName} has been signed by{" "}
            {appName} and is now ready for your signature.
          </Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Please review and sign the contract to finalize your partnership.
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
            Sign Contract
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

export function ContractFullySignedEmail({
  appName,
  contractId,
  creatorName,
}: ContractCompletedOptions) {
  return (
    <Html>
      <Head />
      <Preview>
        Contract Signed - {appName} x {creatorName}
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
            Congratulations! The formal contract between {appName} and{" "}
            {creatorName} has been fully signed by all parties.
          </Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            The signed contract document is available in your dashboard and has
            also been attached to this email.
          </Text>
          <Text style={{ fontSize: "16px", lineHeight: "26px" }}>
            Thank you for being part of this partnership — we're excited to see
            what comes next!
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

export function renderContractCompletionEmail(
  args: CreatorEmailOptions & { cutoffPeriod?: number },
) {
  return render(<ContractCompletionEmail {...args} />);
}

export function renderInvoiceReminderEmail(args: CreatorEmailOptions) {
  return render(<InvoiceReminderEmail {...args} />);
}

export function renderPaymentConfirmationEmail(
  args: PaymentConfirmationOptions,
) {
  return render(<PaymentConfirmationEmail {...args} />);
}

export function renderContractReadyForSigningEmail(
  args: ContractSigningOptions,
) {
  return render(<ContractReadyForSigningEmail {...args} />);
}

export function renderContractFullySignedEmail(args: ContractCompletedOptions) {
  return render(<ContractFullySignedEmail {...args} />);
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
    contractId: v.id("creatorContracts"),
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
    status: v.union(
      v.literal("approved"),
      v.literal("rejected"),
      v.literal("team_rejected"),
      v.literal("needs_review"),
    ),
    founderMessage: v.optional(v.string()),
  },
  handler: async (_, args) => {
    const html = renderVideoStatusUpdateEmail(args);
    const statusText =
      args.status === "approved"
        ? "Approved"
        : args.status === "needs_review"
          ? "Needs Review"
          : args.status === "rejected"
            ? "Rejected"
            : "Rejected by Team";
    await sendEmail({
      to: args.email,
      subject: `Video "${args.projectTitle}" ${statusText} - ${args.appName}`,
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

export const sendContractCompletionEmail = internalAction({
  args: {
    email: v.string(),
    appName: v.string(),
    cutoffPeriod: v.optional(v.number()),
  },
  handler: async (_, args) => {
    const html = renderContractCompletionEmail(args);
    await sendEmail({
      to: args.email,
      subject: `Your contract with ${args.appName} has ended`,
      html,
    });
  },
});

export const sendInvoiceReminderEmail = internalAction({
  args: {
    email: v.string(),
    appName: v.string(),
  },
  handler: async (_, args) => {
    const html = renderInvoiceReminderEmail(args);
    await sendEmail({
      to: args.email,
      subject: `Time to submit your invoice for ${args.appName}`,
      html,
    });
  },
});

export const sendPaymentConfirmationEmail = internalAction({
  args: {
    email: v.string(),
    appName: v.string(),
    campaignName: v.string(),
    paidAmount: v.number(),
    currency: v.union(v.literal("usd"), v.literal("eur"), v.literal("gbp")),
    contractId: v.id("creatorContracts"),
  },
  handler: async (_, args) => {
    const html = renderPaymentConfirmationEmail(args);
    await sendEmail({
      to: args.email,
      subject: `Payment Received - ${args.campaignName} Partnership`,
      html,
    });
  },
});

export const sendContractReadyForSigningEmail = internalAction({
  args: {
    email: v.string(),
    appName: v.string(),
    contractId: v.id("creatorContracts"),
  },
  handler: async (_, args) => {
    const html = renderContractReadyForSigningEmail(args);
    await sendEmail({
      to: args.email,
      subject: `Your contract with ${args.appName} is ready for signing`,
      html,
    });
  },
});

export const sendContractFullySignedEmail = internalAction({
  args: {
    email: v.string(),
    appName: v.string(),
    contractId: v.id("creatorContracts"),
    creatorName: v.string(),
    signedDocumentBase64: v.optional(v.string()),
  },
  handler: async (_, args) => {
    const html = renderContractFullySignedEmail(args);
    const emailOptions = {
      to: args.email,
      subject: `Contract Signed - ${args.appName} x ${args.creatorName}`,
      html,
      ...(args.signedDocumentBase64 && {
        attachments: [
          {
            filename: `${args.appName}_${args.creatorName}_Contract.pdf`,
            content: args.signedDocumentBase64,
            contentType: "application/pdf",
          },
        ],
      }),
    };

    await sendEmail(emailOptions);
  },
});
