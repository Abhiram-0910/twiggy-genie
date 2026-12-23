// The catalog's published vocabulary and accepted spellings. The order of the city enum is part of MCP.
export const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'] as const;

export const CITY_ALIASES = {
  bangalore: 'Bengaluru', bombay: 'Mumbai', newdelhi: 'Delhi', madras: 'Chennai', poona: 'Pune',
} satisfies Record<string, (typeof CITIES)[number]>;

// Keep the example in the published search schema stable for existing clients.
export const SEARCH_QUERY_EXAMPLE = 'paneer biryani';

export const MEAL_DISHES = {
  breakfast: { until: 11, dishes: ['idli', 'dosa', 'upma', 'medu vada', 'paratha'] },
  lunch: { until: 16, dishes: ['thali', 'biryani', 'rice', 'khichdi', 'chole', 'grilled chicken bowl'] },
  snack: { until: 19, dishes: ['chaat', 'puri', 'pav', 'dabeli', 'medu vada', 'roll'] },
  dinner: { until: 23, dishes: ['biryani', 'butter', 'makhani', 'kadai', 'rogan josh', 'curry', 'masala dosa', 'thali', 'noodles'] },
  late_night: { until: 29, dishes: ['noodles', 'fried rice', 'biryani', 'roll', 'brownie', 'gulab jamun'] },
};
