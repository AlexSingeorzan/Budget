import type { Category } from '../model/types';

let order = 0;

/**
 * Default category tree, derived from the user's spreadsheet system:
 * Money In / Bills / Debt / Spending / Savings.
 * Fully editable at runtime — this is only the starting point.
 */
export const DEFAULT_CATEGORIES: Category[] = [
  // Money coming in
  cat('salary', 'Salary', 'income', 'briefcase', { essential: false }),
  cat('other-income', 'Other Income', 'income', 'coins'),

  // Bills (fixed commitments)
  cat('rent-mortgage', 'Rent / Mortgage', 'bills', 'home', { essential: true }),
  cat('utilities', 'Utilities', 'bills', 'bolt', { essential: true }),
  cat('phone', 'Phone Bill', 'bills', 'phone', { essential: true }),
  cat('subscriptions', 'Subscriptions', 'bills', 'repeat', { discretionary: true }),
  cat('gym', 'Gym', 'bills', 'dumbbell'),
  cat('insurance', 'Insurance', 'bills', 'shield', { essential: true }),
  cat('fuel', 'Fuel', 'bills', 'fuel', { essential: true }),
  cat('transport', 'Transport / Leap Card', 'bills', 'bus', { essential: true }),
  cat('grooming', 'Haircuts & Nails', 'bills', 'scissors', { discretionary: true }),

  // Debt
  cat('debt', 'Debt Repayments', 'debt', 'card', { essential: true }),

  // Spending
  cat('groceries', 'Groceries', 'spending', 'cart', { essential: true }),
  cat('eating-out', 'Eating Out', 'spending', 'dining', { discretionary: true }),
  cat('takeaway', 'Takeaway', 'spending', 'scooter', { discretionary: true }),
  cat('coffee', 'Coffee', 'spending', 'coffee', { discretionary: true }),
  cat('snacks-drinks', 'Snacks & Drinks', 'spending', 'cup', { discretionary: true }),
  cat('shopping', 'Shopping', 'spending', 'bag', { discretionary: true }),
  cat('date-nights', 'Date Nights', 'spending', 'heart', { discretionary: true }),
  cat('shared-treat-fund', 'Shared Treat Fund', 'spending', 'gift', { discretionary: true }),
  cat('entertainment', 'Entertainment', 'spending', 'film', { discretionary: true }),
  cat('health', 'Health & Pharmacy', 'spending', 'pill', { essential: true }),
  cat('travel', 'Travel', 'spending', 'plane', { discretionary: true }),
  cat('gifts-events', 'Gifts & Events', 'spending', 'sparkle', { discretionary: true }),
  cat('cash', 'Cash Withdrawals', 'spending', 'banknote', { discretionary: true }),
  cat('misc', 'Miscellaneous', 'spending', 'box', { discretionary: true }),

  // Savings & investing
  cat('savings-transfer', 'Savings Contributions', 'savings', 'bank'),
  cat('pension', 'Pension', 'savings', 'sprout'),
  cat('investments', 'Investments', 'savings', 'chart'),

  // System
  cat('uncategorized', 'Uncategorised', 'system', 'circle'),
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
