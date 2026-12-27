export const MAX_QUANTITY = 20;
export const MAX_PROFILE_BUDGET = 100_000;
export const ASK_AGAIN_ABOVE = 2_000;
export const CONFIRMATION_MINUTES = 10;
export const GROUP_HOURS = 2;
export const MAX_FRIENDS = 10;
export const CHAT_MESSAGES_PER_DAY = 60;
export const ORDER_HISTORY_LIMIT = 50;
export const TEST_TOKEN_LIFETIME_END = '2027-02-07T23:59:59+05:30';
export const TEST_TOKENS_PER_WINDOW = 120;
export const TEST_TOKEN_WINDOW_MINUTES = 10;
export const MAX_SEARCH_RESTAURANTS = 20;
export const DEFAULT_SEARCH_RESTAURANTS = 10;
export const DISHES_PER_RESTAURANT = 5;
export const SPICY_MINIMUM = 3;
export const MILD_MAXIMUM = 1;
export const TRAVEL_SPEED_KMH = 25;
export const TRAVEL_DISTANCE_MULTIPLIER = 1.3;
export const STATUS_SECONDS = { accepted: 60, preparing: 90, driving: 150, delivered: 240 } as const;
/** Only for orders with wishes to the kitchen. The simulated kitchen answers `simulated` seconds after the yes, or `person` seconds after somebody opened its screen. A "can't" waits `choice` seconds for the user. */
export const KITCHEN_SECONDS = { simulated: 75, person: 300, choice: 300 } as const;
/** What a user can choose for Genie's answers. `auto`: the language of each message. */
export const ANSWER_LANGUAGES = ['auto', 'en', 'hi', 'te', 'hinglish'] as const;
export type AnswerLanguage = (typeof ANSWER_LANGUAGES)[number];
