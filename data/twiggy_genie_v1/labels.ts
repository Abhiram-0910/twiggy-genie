// The catalog's published vocabulary and accepted spellings. The order of the city enum is part of MCP.
export const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'] as const;

export const CITY_ALIASES = {
  bangalore: 'Bengaluru', bombay: 'Mumbai', newdelhi: 'Delhi', madras: 'Chennai', poona: 'Pune',
} satisfies Record<string, (typeof CITIES)[number]>;

/** The same cities as people say and write them in the four languages. */
export const SPOKEN_CITIES: Record<(typeof CITIES)[number], string[]> = {
  Bengaluru: ['bangalore', 'बेंगलुरु', 'बेंगलुरू', 'बैंगलोर', 'बंगलौर', 'బెంగళూరు', 'బెంగుళూరు', 'బెంగళూర్', 'బెంగుళూర్'],
  Mumbai: ['bombay', 'मुंबई', 'मुम्बई', 'ముంబై', 'ముంబయి'], Delhi: ['dilli', 'दिल्ली', 'ఢిల్లీ', 'దిల్లీ'], Hyderabad: ['हैदराबाद', 'హైదరాబాద్', 'హైదరాబాదు'],
  Chennai: ['madras', 'चेन्नई', 'చెన్నై'], Pune: ['poona', 'पुणे', 'పూణే', 'పుణె', 'పూణె', 'పుణే'],
};

// Keep the example in the published search schema stable for existing clients.
export const SEARCH_QUERY_EXAMPLE = 'paneer biryani';

export const MEAL_DISHES = {
  breakfast: { until: 11, dishes: ['idli', 'dosa', 'upma', 'medu vada', 'paratha'] },
  lunch: { until: 16, dishes: ['thali', 'biryani', 'rice', 'khichdi', 'chole', 'grilled chicken bowl'] },
  snack: { until: 19, dishes: ['chaat', 'puri', 'pav', 'dabeli', 'medu vada', 'roll'] },
  dinner: { until: 23, dishes: ['biryani', 'butter', 'makhani', 'kadai', 'rogan josh', 'curry', 'masala dosa', 'thali', 'noodles'] },
  late_night: { until: 29, dishes: ['noodles', 'fried rice', 'biryani', 'roll', 'brownie', 'gulab jamun'] },
};
