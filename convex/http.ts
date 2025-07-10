import { ERRORS } from "~/errors";
import { STRIPE_WEBHOOK_SECRET } from "@cvx/env";
import { auth } from "./auth";
import { httpAction } from "@cvx/_generated/server";
import { httpRouter } from "convex/server";
import { stripe } from "@cvx/stripe";

const http = httpRouter();

/**
 * Gets and constructs a Stripe event signature.
 *
 * @throws An error if Stripe signature is missing or if event construction fails.
 * @returns The Stripe event object.
 */
async function getStripeEvent(request: Request) {
  if (!STRIPE_WEBHOOK_SECRET) {
    throw new Error(`Stripe - ${ERRORS.ENVS_NOT_INITIALIZED}`);
  }

  try {
    const signature = request.headers.get("Stripe-Signature");
    if (!signature) throw new Error(ERRORS.STRIPE_MISSING_SIGNATURE);
    const payload = await request.text();
    const event = await stripe.webhooks.constructEventAsync(
      payload,
      signature,
      STRIPE_WEBHOOK_SECRET,
    );
    return event;
  } catch (err: unknown) {
    console.log(err);
    throw new Error(ERRORS.STRIPE_SOMETHING_WENT_WRONG);
  }
}

http.route({
  path: "/stripe/webhook",
  method: "POST",
  handler: httpAction(async (_, request) => {
    const event = await getStripeEvent(request);

    // eslint-disable-next-line no-useless-catch
    try {
      switch (event.type) {
        /**
         * Occurs when a Checkout Session has been successfully completed.
         */
        case "checkout.session.completed": {
          console.log("checkout.session.completed", event);
        }
      }
    } catch (err: unknown) {
      throw err;
    }

    return new Response(null);
  }),
});

auth.addHttpRoutes(http);

export default http;
