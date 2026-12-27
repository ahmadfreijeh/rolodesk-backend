import type { LegacyCurrencyStyle } from '../../../../src/types/legacy.types.js';

// Drifted picklists: other spellings of the same value. The old CRM took these
// fields as free text for its first years, and over ten years many people typed
// them by hand, so the same value is spelled in many ways.

export const COUNTRY_SPELLINGS: Record<string, string[]> = {
  'United States': ['US', 'USA', 'U.S.A.', 'United States of America'],
  'United Kingdom': ['UK', 'U.K.', 'Great Britain', 'England'],
  India: ['IN', 'INDIA', 'Bharat'],
  Germany: ['DE', 'Deutschland', 'GERMANY'],
  Switzerland: ['CH', 'Schweiz', 'Suisse'],
  France: ['FR', 'FRANCE', 'france'],
  Spain: ['ES', 'España', 'SPAIN'],
  Mexico: ['MX', 'México', 'MEXICO'],
  Italy: ['IT', 'Italia', 'italy'],
  Netherlands: ['NL', 'Holland', 'The Netherlands'],
  Poland: ['PL', 'Polska', 'POLAND'],
  'Czech Republic': ['CZ', 'Czechia', 'Czech Rep.'],
  Sweden: ['SE', 'Sverige', 'SWEDEN'],
  Turkey: ['TR', 'Türkiye', 'TURKEY'],
  Brazil: ['BR', 'Brasil', 'BRAZIL'],
  Canada: ['CA', 'CANADA', 'canada'],
  Australia: ['AU', 'AUS', 'AUSTRALIA'],
  'South Africa': ['ZA', 'RSA', 'S. Africa'],
  Norway: ['NO', 'Norge', 'NORWAY'],
  Denmark: ['DK', 'Danmark', 'DENMARK'],
  Japan: ['JP', 'JPN', 'JAPAN'],
  Kuwait: ['KW', 'KUWAIT', 'State of Kuwait'],
  'United Arab Emirates': ['UAE', 'U.A.E.', 'Emirates'],
  Singapore: ['SG', 'SGP', 'SINGAPORE'],
};

export const SECTOR_SPELLINGS: Record<string, string[]> = {
  Automotive: ['Auto', 'Automotives', 'Cars'],
  'Aerospace and Defence': ['Aerospace & Defense', 'A&D', 'Aerospace'],
  Banking: ['Banks', 'BANKING', 'Financial Services'],
  'Consumer Goods': ['FMCG', 'CPG', 'Consumer'],
  Energy: ['Oil & Gas', 'ENERGY', 'Energy/Utilities'],
  Healthcare: ['Health Care', 'Health', 'healthcare'],
  Industrials: ['Industrial', 'Manufacturing', 'INDUSTRIALS'],
  Insurance: ['Insurers', 'INSURANCE', 'Ins.'],
  'Media and Entertainment': ['Media', 'Media & Ent.', 'TMT - Media'],
  Pharmaceuticals: ['Pharma', 'PHARMA', 'Pharmaceutical'],
  Retail: ['Retailers', 'RETAIL', 'retail'],
  Technology: ['Tech', 'IT', 'Hi-Tech'],
  Telecommunications: ['Telecom', 'Telco', 'Telecoms'],
  'Transport and Logistics': ['Logistics', 'Transportation', 'T&L'],
};

export const STATUS_SPELLINGS: Record<string, string[]> = {
  Open: ['open', 'active', 'Active', '1', 'In progress'],
  Closed: ['closed', 'CLOSED', 'inactive', '0', 'Done'],
};

export const CLIENT_TYPE_SPELLINGS: Record<string, string[]> = {
  consulting: ['Consultancy', 'CONSULTING', 'Consulting firm', 'cons.'],
  fund: ['Fund', 'Investment fund', 'PE', 'Hedge Fund/PE'],
  corporate: ['Corp', 'Corporate', 'Company', 'corp.'],
};

export const CURRENCY_STYLES: Record<string, LegacyCurrencyStyle> = {
  USD: { symbol: '$#', word: '# dollars' },
  GBP: { symbol: '£#', word: '# pounds' },
  INR: { symbol: '₹#', word: 'Rs. #' },
  EUR: { symbol: '€#', word: '# euros' },
  CHF: { symbol: 'Fr. #', word: '# francs' },
  MXN: { symbol: 'MX$#', word: '# pesos' },
  PLN: { symbol: '# zł', word: '# zloty' },
  CZK: { symbol: '# Kč', word: '# koruna' },
  SEK: { symbol: '# kr', word: '# kronor' },
  TRY: { symbol: '₺#', word: '# lira' },
  BRL: { symbol: 'R$ #', word: '# reais' },
  CAD: { symbol: 'C$#', word: '# Canadian dollars' },
  AUD: { symbol: 'A$#', word: '# Australian dollars' },
  ZAR: { symbol: 'R #', word: '# rand' },
  NOK: { symbol: '# kr', word: '# kroner' },
  DKK: { symbol: '# kr', word: '# kroner' },
  JPY: { symbol: '¥#', word: '# yen' },
  KWD: { symbol: 'KD #', word: '# dinars' },
  AED: { symbol: 'Dhs #', word: '# dirhams' },
  SGD: { symbol: 'S$#', word: '# Singapore dollars' },
};
