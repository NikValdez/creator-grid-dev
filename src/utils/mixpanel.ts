import mixpanel from "mixpanel-browser";

// Track if Mixpanel is properly initialized and working
let mixpanelWorking = false;

// Initialize Mixpanel - this should be called once at app startup
export const initMixpanel = () => {
  const token = import.meta.env.VITE_MIXPANEL_TOKEN;

  if (!token) {
    console.warn("VITE_MIXPANEL_TOKEN not found. Mixpanel tracking disabled.");
    return;
  }

  try {
    mixpanel.init(token, {
      debug: import.meta.env.DEV, // Enable debug in development
      track_pageview: true,
      persistence: "localStorage",
      // Add error handling for blocked requests
      ignore_dnt: false, // Respect Do Not Track
    });

    console.log("Mixpanel initialization attempted");
  } catch (error) {
    console.warn("Failed to initialize Mixpanel:", error);
    mixpanelWorking = false;
  }
};

// Utility functions for common tracking operations
export const analytics = {
  // Identify user - call this when user logs in
  identify: (userId: string) => {
    if (!isMixpanelEnabled() || !mixpanelWorking) return;
    try {
      mixpanel.identify(userId);
    } catch (error) {
      console.warn("Mixpanel identify failed:", error);
    }
  },

  // Set user properties
  setUserProperties: (properties: Record<string, unknown>) => {
    if (!isMixpanelEnabled() || !mixpanelWorking) return;
    try {
      mixpanel.people.set(properties);
    } catch (error) {
      console.warn("Mixpanel setUserProperties failed:", error);
    }
  },

  // Track events
  track: (eventName: string, properties?: Record<string, unknown>) => {
    if (!isMixpanelEnabled() || !mixpanelWorking) return;
    try {
      mixpanel.track(eventName, properties);
    } catch (error) {
      console.warn("Mixpanel track failed:", error);
    }
  },

  // Track page views (if you want manual control)
  trackPageView: (pageName: string, properties?: Record<string, unknown>) => {
    if (!isMixpanelEnabled() || !mixpanelWorking) return;
    try {
      mixpanel.track("Page View", {
        page: pageName,
        ...properties,
      });
    } catch (error) {
      console.warn("Mixpanel trackPageView failed:", error);
    }
  },

  // Set super properties (properties that are sent with every event)
  setSuperProperties: (properties: Record<string, unknown>) => {
    if (!isMixpanelEnabled() || !mixpanelWorking) return;
    try {
      mixpanel.register(properties);
    } catch (error) {
      console.warn("Mixpanel setSuperProperties failed:", error);
    }
  },

  // Alias user (useful for connecting anonymous user with identified user)
  alias: (alias: string) => {
    if (!isMixpanelEnabled() || !mixpanelWorking) return;
    try {
      mixpanel.alias(alias);
    } catch (error) {
      console.warn("Mixpanel alias failed:", error);
    }
  },

  // Reset user (useful for logout)
  reset: () => {
    if (!isMixpanelEnabled() || !mixpanelWorking) return;
    try {
      mixpanel.reset();
    } catch (error) {
      console.warn("Mixpanel reset failed:", error);
    }
  },

  // Check if analytics is working
  isWorking: () => {
    return isMixpanelEnabled() && mixpanelWorking;
  },
};

// Helper function to check if Mixpanel is enabled
const isMixpanelEnabled = (): boolean => {
  return !!import.meta.env.VITE_MIXPANEL_TOKEN;
};

// Export the raw mixpanel instance if needed for advanced usage
export { mixpanel };
