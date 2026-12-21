import { type Delivery } from './catalog.js';
import { REFERRAL_BONUS_DAYS } from './referral.js';

/**
 * What the plans cost.
 *
 * Prices live here rather than in the page that renders them, for the same
 * reason the catalogue does: a number typed into markup is a number nobody
 * finds when it changes, and a landing page quoting a stale price is worse than
 * one quoting none.
 *
 * `includes` is a delivery list, not a hand-written feature list. The apps each
 * plan offers are then derived from the catalogue, so adding an activity puts
 * it in the right tier automatically instead of relying on someone remembering
 * to update the pricing table too.
 *
 * There is no payment processing anywhere in this repository. Nobody can be
 * charged, and these figures are an announcement rather than a checkout.
 */
export const TRIAL_DAYS = 0;

/**
 * What each child beyond the included two costs, as a fraction of the plan's
 * monthly price. Held here rather than per plan because it is one commercial
 * decision -- half price for a sibling -- and two copies of it would eventually
 * disagree.
 */
export const EXTRA_CHILD_RATE = 0.5;

/** Households larger than this are a support conversation, not a form. */
export const MAX_CHILDREN = 8;

/**
 * How long after a first charge a household can change its mind and have the
 * money back in full.
 *
 * A commercial decision rather than a legal minimum -- India has no statutory
 * cooling-off period for a digital subscription. It lives here rather than in
 * the refunds page because a payment provider, a customer and whoever answers
 * the email all have to be told the same number.
 */
export const REFUND_WINDOW_DAYS = 7;

export const PLAN_IDS = ['lite', 'pro'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  /** Rupees per month, before the launch offer. */
  listPriceInr: number;
  /** Rupees per month, during the launch offer. */
  offerPriceInr: number;
  /** Children covered by the base price, before any per-child addition. */
  includedChildren: number;
  /** No trial or subscription starts from a waitlist request. */
  trialDays: number;
  /** Which delivery kinds this plan includes; the app list follows from it. */
  includes: readonly Delivery[];
  /** Points that are not simply "which apps", in the order they matter. */
  extras: readonly string[];

  /**
   * Set when something the plan promises is not yet running.
   *
   * This is deliberately part of the plan rather than a footnote on the page.
   * A tier whose headline feature does not exist yet should not be able to be
   * rendered without saying so -- the type makes forgetting it a visible
   * omission rather than an invisible one.
   */
  pending?: string;
}

export const PLANS: readonly Plan[] = [
  {
    id: 'lite',
    name: 'Lite',
    tagline: 'Everything that runs in the browser, for every child in the house.',
    listPriceInr: 999,
    offerPriceInr: 299,
    includedChildren: 2,
    trialDays: TRIAL_DAYS,
    includes: ['local'],
    extras: [
      'A profile for each child, with their own PIN and their own progress',
      'Every parent control: daily and weekly limits, curfews, per-app permissions',
      'Reading, spelling, times tables, music and the map of India — not only games',
      'A new challenge every week, and a certificate to show for it',
      'Runs in the browser your TV, laptop or tablet already has',
      'Works with the remote alone — no keyboard needed to get started',
      'No adverts, no chat, and nobody who can reach your child',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'A whole Linux computer, streamed to the same screen.',
    listPriceInr: 1999,
    offerPriceInr: 999,
    includedChildren: 2,
    trialDays: 0,
    includes: ['local', 'hosted'],

    extras: [
      'Everything in Lite',
      'A real desktop, streamed — nothing to install and nothing to break',
      'A locked-down browser that can only reach sites we have allowed',
      'Files that persist between sessions',
    ],
    pending:
      'The streamed desktop is still in development. Pro is priced and listed here, but not yet open.',
  },
];

/**
 * How many free days a household actually gets.
 *
 * The referral bonus extends a trial; it never creates one. Adding seven days
 * to a plan that offers none would hand out free streamed desktops to anyone
 * who pasted a code, which is the opposite of what the referral is for.
 */
export function trialDaysFor(
  plan: Plan,
  { referred = false }: { referred?: boolean } = {},
): number {
  if (plan.trialDays === 0) return 0;
  return plan.trialDays + (referred ? REFERRAL_BONUS_DAYS : 0);
}

/** The plan whose trial the marketing pages talk about when none is named. */
export const TRIAL_PLAN_ID: PlanId = 'lite';

export function planById(id: PlanId): Plan {
  const plan = PLANS.find((p) => p.id === id);
  if (!plan) throw new Error(`Unknown plan: ${id}`);
  return plan;
}

/** Whole-percent saving, rounded down so the claim is never overstated. */
export function discountPercent(plan: Plan): number {
  return Math.floor(((plan.listPriceInr - plan.offerPriceInr) / plan.listPriceInr) * 100);
}

/** Round one sibling rate once, then add that integer for every extra child. */
export function monthlyPriceInr(
  plan: Plan,
  children: number,
  { offer = true }: { offer?: boolean } = {},
): number {
  const base = offer ? plan.offerPriceInr : plan.listPriceInr;
  const extra = Math.max(0, children - plan.includedChildren);
  return base + extra * extraChildPriceInr(plan, { offer });
}

/** The monthly cost of one additional child, at the price a household is on. */
export function extraChildPriceInr(plan: Plan, { offer = true }: { offer?: boolean } = {}): number {
  return Math.round((offer ? plan.offerPriceInr : plan.listPriceInr) * EXTRA_CHILD_RATE);
}

/**
 * Rupees, grouped the Indian way -- 1,99,999 rather than 199,999. Whole rupees
 * only: every price here is an integer, and trailing `.00` on a price tag reads
 * like a form field.
 */
export function formatInr(amount: number): string {
  return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount)}`;
}
