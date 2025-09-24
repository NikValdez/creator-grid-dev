import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import { render } from "@react-email/render";

type SupportRequestEmailOptions = {
  type: "feature_request" | "bug" | "other";
  subject: string;
  description: string;
  userEmail?: string;
  userName?: string;
  creatorHandle?: string;
  creatorPlatform?: string;
  attachments?: Array<{
    filename: string;
    contentType: string;
    size: number;
    storageUrl: string;
  }>;
  requestId: string;
};

const getTypeLabel = (type: string) => {
  switch (type) {
    case "feature_request":
      return "Feature Request";
    case "bug":
      return "Bug Report";
    default:
      return "Other";
  }
};

const getTypeEmoji = (type: string) => {
  switch (type) {
    case "feature_request":
      return "💡";
    case "bug":
      return "🐛";
    default:
      return "❓";
  }
};

export function SupportRequestEmail({
  type,
  subject,
  description,
  userEmail,
  userName,
  creatorHandle,
  creatorPlatform,
  attachments,
  requestId,
}: SupportRequestEmailOptions) {
  const typeLabel = getTypeLabel(type);
  const typeEmoji = getTypeEmoji(type);

  return (
    <Html>
      <Head />
      <Preview>
        New {typeLabel}: {subject}
      </Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Img
              src="https://updates.creatorgrid.io/images/convex-email-logo.jpg"
              width="150"
              height="50"
              alt="CreatorGrid"
              style={logo}
            />
          </Section>

          <Section style={content}>
            <Heading style={h1}>{typeEmoji} New Support Request</Heading>

            <Section style={infoSection}>
              <Text style={label}>Request Type:</Text>
              <Text style={value}>{typeLabel}</Text>
            </Section>

            <Section style={infoSection}>
              <Text style={label}>Subject:</Text>
              <Text style={value}>{subject}</Text>
            </Section>

            <Section style={infoSection}>
              <Text style={label}>Description:</Text>
              <Text style={descriptionStyle}>{description}</Text>
            </Section>

            <Section style={infoSection}>
              <Text style={label}>Request ID:</Text>
              <Text style={value}>{requestId}</Text>
            </Section>

            {userEmail && (
              <Section style={infoSection}>
                <Text style={label}>User Email:</Text>
                <Text style={value}>{userEmail}</Text>
              </Section>
            )}

            {userName && (
              <Section style={infoSection}>
                <Text style={label}>User Name:</Text>
                <Text style={value}>{userName}</Text>
              </Section>
            )}

            {creatorHandle && creatorPlatform && (
              <Section style={infoSection}>
                <Text style={label}>Creator Profile:</Text>
                <Text style={value}>
                  @{creatorHandle} on {creatorPlatform}
                </Text>
              </Section>
            )}

            {attachments && attachments.length > 0 && (
              <Section style={infoSection}>
                <Text style={label}>Attachments ({attachments.length}):</Text>
                {attachments.map((attachment, index) => (
                  <Section key={index} style={attachmentSection}>
                    <Text style={attachmentInfo}>
                      • {attachment.filename} ({attachment.contentType},{" "}
                      {Math.round(attachment.size / 1024)}KB)
                    </Text>
                    <Text style={attachmentLink}>
                      📎{" "}
                      <a href={attachment.storageUrl} style={linkStyle}>
                        Download: {attachment.filename}
                      </a>
                    </Text>
                  </Section>
                ))}
                <Text style={attachmentNote}>
                  Note: Click the download links above to access the attached
                  files. Links are valid and secure through Convex storage.
                </Text>
              </Section>
            )}
          </Section>

          <Section style={footer}>
            <Text style={footerText}>
              This is an automated message from the CreatorGrid Grow support
              system.
            </Text>
            <Text style={footerText}>
              Respond to this email or manage requests in the admin panel.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export function renderSupportRequestEmail(args: SupportRequestEmailOptions) {
  return render(<SupportRequestEmail {...args} />);
}

// Styles
const main = {
  backgroundColor: "#f6f9fc",
  fontFamily:
    '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const container = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "20px 0 48px",
  marginBottom: "64px",
};

const header = {
  padding: "20px 30px",
  textAlign: "center" as const,
};

const logo = {
  margin: "0 auto",
};

const content = {
  padding: "0 30px",
};

const h1 = {
  color: "#1f2937",
  fontSize: "24px",
  fontWeight: "bold",
  margin: "30px 0",
  padding: "0",
  lineHeight: "1.3",
};

const infoSection = {
  marginBottom: "20px",
};

const label = {
  color: "#6b7280",
  fontSize: "14px",
  fontWeight: "600",
  margin: "0 0 4px 0",
  textTransform: "uppercase" as const,
  letterSpacing: "0.5px",
};

const value = {
  color: "#1f2937",
  fontSize: "16px",
  margin: "0 0 16px 0",
  lineHeight: "1.4",
};

const descriptionStyle = {
  color: "#1f2937",
  fontSize: "16px",
  margin: "0 0 16px 0",
  lineHeight: "1.6",
  whiteSpace: "pre-wrap" as const,
  backgroundColor: "#f9fafb",
  padding: "16px",
  borderRadius: "8px",
  border: "1px solid #e5e7eb",
};

const attachmentSection = {
  marginBottom: "12px",
  padding: "8px 0",
};

const attachmentInfo = {
  color: "#1f2937",
  fontSize: "14px",
  margin: "4px 0",
  fontFamily: "monospace",
};

const attachmentLink = {
  color: "#2563eb",
  fontSize: "14px",
  margin: "4px 0 8px 0",
  fontWeight: "500" as const,
};

const linkStyle = {
  color: "#2563eb",
  textDecoration: "none",
  fontWeight: "500" as const,
};

const attachmentNote = {
  color: "#6b7280",
  fontSize: "12px",
  margin: "8px 0 16px 0",
  fontStyle: "italic" as const,
};

const footer = {
  padding: "20px 30px",
  borderTop: "1px solid #e5e7eb",
  marginTop: "32px",
};

const footerText = {
  color: "#6b7280",
  fontSize: "12px",
  lineHeight: "1.4",
  margin: "0 0 8px 0",
};
