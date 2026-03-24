import Stripe from "stripe";
import { env } from "./env.js";

let stripeClient = null;

if (env.stripeSecretKey) {
  stripeClient = new Stripe(env.stripeSecretKey, {
    apiVersion: "2025-02-24.acacia",
  });
}

export function getStripeClient() {
  return stripeClient;
}

export function hasStripeConfig() {
  return Boolean(
    env.stripeSecretKey &&
      env.stripePriceMonthly &&
      env.stripePriceYearly &&
      env.stripeWebhookSecret,
  );
}
