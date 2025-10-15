"use node";

import { MIXPANEL_PROJECT_ID, MIXPANEL_TOKEN } from "@cvx/env";

import { internalAction } from "./_generated/server";
import { v } from "convex/values";

/**
 * Server-side Mixpanel tracking utility for Convex actions
 * Uses the Mixpanel Import API for server-side event tracking
 */

/**
 * Track an event to Mixpanel from a Convex action
 */
export const trackEvent = internalAction({
  args: {
    eventName: v.string(),
    userEmail: v.string(),
    properties: v.optional(v.any()),
  },
  handler: async (_, args) => {
    // Skip tracking if no token or project ID is configured
    if (!MIXPANEL_TOKEN || !MIXPANEL_PROJECT_ID) {
      console.warn(
        "MIXPANEL_TOKEN or MIXPANEL_PROJECT_ID not configured, skipping event tracking",
      );
      return;
    }

    try {
      // Prepare the event payload using Mixpanel's Import API format
      // Note: Import API expects an array of events
      const payload = [
        {
          event: args.eventName,
          properties: {
            distinct_id: args.userEmail,
            time: Date.now(), // Unix timestamp in milliseconds for Import API
            $insert_id: `${args.userEmail}-${args.eventName}-${Date.now()}`, // Dedupe ID
            token: MIXPANEL_TOKEN, // Include token in properties
            ...sanitizeProperties(args.properties || {}),
          },
        },
      ];

      // Create Basic Auth header using project token as username
      const authHeader = `Basic ${Buffer.from(`${MIXPANEL_TOKEN}:`).toString("base64")}`;

      // Send to Mixpanel Import API with project_id in URL
      const response = await fetch(
        `https://api.mixpanel.com/import?project_id=${MIXPANEL_PROJECT_ID}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: authHeader,
          },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error(
          `Mixpanel tracking failed (${response.status}):`,
          errorText,
        );
        return;
      }

      // Mixpanel Import API can return either a number (1 for success, 0 for failure)
      // or a JSON object with status information
      const responseText = await response.text();

      // Try to parse as JSON first, if that fails treat it as a number
      let result: number | Record<string, unknown>;
      try {
        result = JSON.parse(responseText);
      } catch {
        // If not JSON, try to parse as a number
        result = parseInt(responseText, 10);
      }

      // Check for success - handle both numeric and object responses
      const isSuccess =
        result === 1 || // Numeric success response
        (typeof result === "object" &&
          (result.status === "success" || result.code === 200));

      if (isSuccess) {
        console.log(
          `✓ Mixpanel event tracked successfully: ${args.eventName} for ${args.userEmail}`,
        );
      } else {
        console.error(
          "Mixpanel tracking failed - Response:",
          typeof result === "object" ? JSON.stringify(result, null, 2) : result,
        );
      }
    } catch (error) {
      console.error("Error tracking Mixpanel event:", error);
      // Don't throw - we don't want tracking errors to break the main flow
    }
  },
});

/**
 * Sanitize properties for Mixpanel
 * Converts Convex IDs and other objects to strings
 */
function sanitizeProperties(
  properties: Record<string, unknown>,
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(properties)) {
    if (value === null || value === undefined) {
      continue;
    }

    if (typeof value === "object" && value !== null) {
      if (Array.isArray(value)) {
        sanitized[key] = value.map((item) =>
          typeof item === "object" && item !== null ? String(item) : item,
        );
      } else {
        // Convert objects (including Convex IDs) to strings
        sanitized[key] = String(value);
      }
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}
