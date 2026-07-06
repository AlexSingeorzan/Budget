import type { Category } from '../model/types';

let order = 0;

/**
 * Default category tree, derived from the user's spreadsheet system:
 * Money In / Bills / Debt / Spending / Savings.
 * Fully editable at runtime — this is only the starting point.
 */
export const DEFAULT_CATEGORIES: Category[] = [
  // Money coming in
  cat('salary', 'Salary', 'income', '💼', { essential: false }),
  cat('other-income', 'Other Income', 'income', '🪙'),

  // Bills (fixed commitments)
  cat('rent-mortgage', 'Rent / Mortgage', 'bills', '🏠', { essential: true }),
  cat('utilities', 'Utilities', 'bills', '💡', { essential: true }),
  cat('phone', 'Phone Bill', 'bills', '📱', { essential: true }),
  cat('subscriptions', 'Subscriptions', 'bills', '🔁', { discretionary: true }),
  cat('gym', 'Gym', 'bills', '🏋️'),
  cat('insurance', 'Insurance', 'bills', '🛡️', { essential: true }),
  cat('fuel', 'Fuel', 'bills', '⛽', { essential: true }),
  cat('transport', 'Transport / Leap Card', 'bills', '🚌', { essential: true }),
  cat('grooming', 'Haircuts & Nails', 'bills', '💇', { discretionary: true }),

  // Debt
  cat('debt', 'Debt Repayments', 'debt', '💳', { essential: true }),

  // Spending
  cat('groceries', 'Groceries', 'spending', '🛒', { essential: true }),
  cat('eating-out', 'Eating Out', 'spending', '🍽️', { discretionary: true }),
  cat('takeaway', 'Takeaway', 'spending', '🛵', { discretionary: true }),
  cat('coffee', 'Coffee', 'spending', '☕', { discretionary: true }),
  cat('snacks-drinks', 'Snacks & Drinks', 'spending', '🥤', { discretionary: true }),
  cat('shopping', 'Shopping', 'spending', '🛍️', { discretionary: true }),
  cat('date-nights', 'Date Nights', 'spending', '🌹', { discretionary: true }),
  cat('shared-treat-fund', 'Shared Treat Fund', 'spending', '🎁', { discretionary: true }),
  cat('entertainment', 'Entertainment', 'spending', '🎬', { discretionary: true }),
  cat('health', 'Health & Pharmacy', 'spending', '💊', { essential: true }),
  cat('travel', 'Travel', 'spending', '✈️', { discretionary: true }),
  cat('gifts-events', 'Gifts & Events', 'spending', '🎉', { discretionary: true }),
  cat('cash', 'Cash Withdrawals', 'spending', '🏧', { discretionary: true }),
  cat('misc', 'Miscellaneous', 'spending', '📦', { discretionary: true }),

  // Savings & investing
  cat('savings-transfer', 'Savings Contributions', 'savings', '🏦'),
  cat('pension', 'Pension', 'savings', '🌱'),
  cat('investments', 'Investments', 'savings', '📈'),

  // System
  cat('uncategorized', 'Uncategorised', 'system', '❓'),
];

function cat(
  id: string,
  name: string,
  group: Category['group'],
  icon: string,
  flags: { discretionary?: boolean; essential?: boolean } = {},
): Category {
  return {
    id,
    name,
    group,
    icon,
    discretionary: flags.discretionary ?? false,
    essential: flags.essential ?? false,
    monthlyBudgetCents: null,
    archived: false,
    sortOrder: order++,
  };
}

/**
 * Seed merchant → category rules (Irish + common international merchants).
 * Matched against the normalised merchant string. First hit wins;
 * learned (user-taught) rules always take precedence over these.
 */
export const SEED_RULES: Array<{ pattern: RegExp; categoryId: string }> = [
  // Income
  { pattern: /\b(salary|payroll|wages|jp ?morgan|jpm)\b/, categoryId: 'salary' },

  // Groceries
  { pattern: /\b(tesco|lidl|aldi|dunnes|supervalu|centra|spar|marks ?& ?spencer|m&s)\b/, categoryId: 'groceries' },

  // Fuel & transport
  { pattern: /\b(circle ?k|maxol|applegreen|texaco|esso|shell)\b/, categoryId: 'fuel' },
  { pattern: /\b(leap ?card|leapcard|irish ?rail|dublin ?bus|luas|tfi|free ?now|freenow|uber|bolt)\b/, categoryId: 'transport' },

  // Coffee
  { pattern: /\b(starbucks|costa|butlers ?chocolate|insomnia|caffe ?nero|3fe|coffee)\b/, categoryId: 'coffee' },

  // Eating out & takeaway
  { pattern: /\b(deliveroo|just ?eat|uber ?eats)\b/, categoryId: 'takeaway' },
  { pattern: /\b(mcdonalds|mc ?donald|burger ?king|kfc|supermac|nandos|five ?guys|wagamama|milano|zizzi|chopped|boojum|bunsen|restaurant|bistro|pizzeria)\b/, categoryId: 'eating-out' },

  // Subscriptions
  { pattern: /\b(spotify|netflix|disney|youtube ?premium|apple ?(one|music|tv)|icloud|applecare|amazon ?prime|audible|hbo|paramount|chatgpt|openai|anthropic|claude\.ai|adobe|dropbox|notion|patreon|nordvpn|playstation ?plus|xbox ?game ?pass)\b/, categoryId: 'subscriptions' },

  // Housing
  { pattern: /\b(rent|mortgage|landlord|letting)\b/, categoryId: 'rent-mortgage' },

  // Phone & utilities
  { pattern: /\b(vodafone|three|eir|48 ?mobile|gomo|tesco ?mobile)\b/, categoryId: 'phone' },
  { pattern: /\b(electric ?ireland|bord ?gais|sse ?airtricity|energia|pinergy|irish ?water|virgin ?media|sky ?ireland)\b/, categoryId: 'utilities' },

  // Gym & grooming
  { pattern: /\b(flyefit|gym ?plus|ben ?dunne|westwood|f45|fitness)\b/, categoryId: 'gym' },
  { pattern: /\b(barber|hair|salon|nails?|beauty)\b/, categoryId: 'grooming' },

  // Shopping
  { pattern: /\b(amazon(?! ?prime)|penneys|primark|zara|h ?& ?m|tk ?maxx|arnotts|brown ?thomas|next|asos|shein|ikea|harvey ?norman|currys|argos|smyths)\b/, categoryId: 'shopping' },

  // Health
  { pattern: /\b(boots|pharmacy|chemist|lloyds|hickeys|vhi|laya|irish ?life ?health|doctor|dental|clinic)\b/, categoryId: 'health' },

  // Entertainment
  { pattern: /\b(cinema|odeon|imc|ticketmaster|steam|nintendo)\b/, categoryId: 'entertainment' },

  // Travel
  { pattern: /\b(ryanair|aer ?lingus|booking\.com|airbnb|hostel|hotel|expedia|trainline)\b/, categoryId: 'travel' },

  // Snacks & drinks (pubs, off-licences, small food)
  { pattern: /\b(off ?licence|o ?briens ?wine|carry ?out|pub|tavern|brewery)\b/, categoryId: 'snacks-drinks' },

  // Cash
  { pattern: /\b(atm|cash ?withdrawal|an ?post ?cash)\b/, categoryId: 'cash' },

  // Insurance
  { pattern: /\b(axa|allianz|aviva|zurich|liberty ?insurance|chill ?insurance|an ?post ?insurance)\b/, categoryId: 'insurance' },

  // Savings & investments
  { pattern: /\b(boi ?savings|savings ?account|raisin|trade ?republic|degiro|revolut ?savings|vault)\b/, categoryId: 'savings-transfer' },
  { pattern: /\b(pension|prsa|zurich ?life|irish ?life ?pension)\b/, categoryId: 'pension' },
  { pattern: /\b(etf|vanguard|blackrock|justetf)\b/, categoryId: 'investments' },

  // Debt
  { pattern: /\b(loan ?repayment|credit ?union ?loan|avant ?money|humm|klarna)\b/, categoryId: 'debt' },
];

/** Merchants whose recurring charges should be treated as subscriptions in insights. */
export const SUBSCRIPTION_HINTS =
  /\b(spotify|netflix|disney|youtube|apple|icloud|applecare|prime|audible|hbo|paramount|chatgpt|openai|adobe|dropbox|notion|patreon|nordvpn|playstation|xbox|gym|flyefit|f45|westwood)\b/;
