// Map of 2-letter country codes to full country names
const COUNTRY_CODE_TO_NAME: Record<string, string> = {
  // Western Europe
  'pl': 'Poland',
  'de': 'Germany',
  'es': 'Spain',
  'it': 'Italy',
  'fr': 'France',
  'pt': 'Portugal',
  'nl': 'Netherlands',
  'be': 'Belgium',
  'at': 'Austria',
  'ch': 'Switzerland',
  'lu': 'Luxembourg',
  'li': 'Liechtenstein',
  'mc': 'Monaco',
  
  // Central & Eastern Europe
  'cz': 'Czech Republic',
  'hu': 'Hungary',
  'ro': 'Romania',
  'bg': 'Bulgaria',
  'sk': 'Slovakia',
  'si': 'Slovenia',
  'hr': 'Croatia',
  'rs': 'Serbia',
  'ba': 'Bosnia and Herzegovina',
  'me': 'Montenegro',
  'mk': 'North Macedonia',
  'al': 'Albania',
  'xk': 'Kosovo',
  
  // Southern Europe
  'gr': 'Greece',
  'cy': 'Cyprus',
  'mt': 'Malta',
  'sm': 'San Marino',
  'va': 'Vatican City',
  
  // Northern Europe
  'se': 'Sweden',
  'no': 'Norway',
  'dk': 'Denmark',
  'fi': 'Finland',
  'is': 'Iceland',
  
  // British Isles
  'gb': 'United Kingdom',
  'uk': 'United Kingdom',
  'ie': 'Ireland',
  
  // Baltic States
  'ee': 'Estonia',
  'lv': 'Latvia',
  'lt': 'Lithuania',
  
  // Eastern Europe
  'ua': 'Ukraine',
  'by': 'Belarus',
  'md': 'Moldova',
  
  // Other supported countries
  'sg': 'Singapore',
  'us': 'United States',
  'ca': 'Canada',
  'au': 'Australia',
  'nz': 'New Zealand',
  'ad': 'Andorra',
};

// Reverse map: full country name to 2-letter code (uppercase)
const COUNTRY_NAME_TO_CODE: Record<string, string> = {
  'poland': 'PL',
  'germany': 'DE',
  'deutschland': 'DE',
  'spain': 'ES',
  'españa': 'ES',
  'italy': 'IT',
  'italia': 'IT',
  'france': 'FR',
  'portugal': 'PT',
  'netherlands': 'NL',
  'belgium': 'BE',
  'austria': 'AT',
  'österreich': 'AT',
  'switzerland': 'CH',
  'luxembourg': 'LU',
  'liechtenstein': 'LI',
  'monaco': 'MC',
  'czech republic': 'CZ',
  'czechia': 'CZ',
  'hungary': 'HU',
  'romania': 'RO',
  'bulgaria': 'BG',
  'slovakia': 'SK',
  'slovenia': 'SI',
  'croatia': 'HR',
  'hrvatska': 'HR',
  'serbia': 'RS',
  'bosnia and herzegovina': 'BA',
  'montenegro': 'ME',
  'north macedonia': 'MK',
  'albania': 'AL',
  'kosovo': 'XK',
  'greece': 'GR',
  'cyprus': 'CY',
  'malta': 'MT',
  'san marino': 'SM',
  'vatican city': 'VA',
  'sweden': 'SE',
  'norway': 'NO',
  'denmark': 'DK',
  'finland': 'FI',
  'iceland': 'IS',
  'united kingdom': 'GB',
  'uk': 'GB',
  'ireland': 'IE',
  'estonia': 'EE',
  'latvia': 'LV',
  'lithuania': 'LT',
  'ukraine': 'UA',
  'belarus': 'BY',
  'moldova': 'MD',
  'singapore': 'SG',
  'united states': 'US',
  'usa': 'US',
  'canada': 'CA',
  'australia': 'AU',
  'new zealand': 'NZ',
  'andorra': 'AD',
};

// Valid 2-letter country codes (lowercase)
const VALID_COUNTRY_CODES = Object.keys(COUNTRY_CODE_TO_NAME);

/**
 * Get full country name from a country code
 * @param countryCode - 2-letter country code (e.g., "de", "DE")
 * @returns Full country name (e.g., "Germany") or the input uppercased if not found
 */
export const getCountryName = (countryCode: string | null): string => {
  if (!countryCode) return 'Unknown';
  return COUNTRY_CODE_TO_NAME[countryCode.toLowerCase()] || countryCode.toUpperCase();
};

/**
 * Get normalized uppercase 2-letter country code
 * Accepts either a 2-letter code or full country name
 * @param country - Country code or name (e.g., "de", "Germany", "SPAIN")
 * @returns Uppercase 2-letter code (e.g., "DE") or null if not mappable
 */
export const getCountryCodeNormalized = (country: string | null | undefined): string | null => {
  if (!country) return null;
  
  const normalized = country.toLowerCase().trim();
  
  // If already a valid 2-letter code, return uppercase
  if (VALID_COUNTRY_CODES.includes(normalized)) {
    return normalized.toUpperCase();
  }
  
  // Try to map from full country name
  const code = COUNTRY_NAME_TO_CODE[normalized];
  if (code) {
    return code;
  }
  
  // If input is already 2 chars, return uppercase (might be a valid code we don't have)
  if (normalized.length === 2) {
    return normalized.toUpperCase();
  }
  
  return null;
};

/**
 * Check if a country value (code or name) is valid and mappable
 * @param country - Country code or name
 * @returns true if the country can be normalized to a valid code
 */
export const isValidCountryValue = (country: string | null | undefined): boolean => {
  return getCountryCodeNormalized(country) !== null;
};

/**
 * Get country flag emoji from a country code
 * @param countryCode - 2-letter country code (e.g., "de", "DE", "it")
 * @returns Flag emoji (e.g., "🇩🇪") or empty string if not valid
 */
export const getCountryFlag = (countryCode: string | null | undefined): string => {
  if (!countryCode || countryCode.length !== 2) return '';
  
  // Normalize UK to GB for valid flag emoji
  const code = countryCode.toUpperCase() === 'UK' ? 'GB' : countryCode.toUpperCase();
  // Convert country code to regional indicator symbols
  const codePoints = [...code].map(char => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
};
