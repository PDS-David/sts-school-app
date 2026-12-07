// Static branding for the two schools. These are fixed identities (matching
// schema.sql's seeded `schools` rows), bundled locally so logos render even
// offline and without any backend/API changes.

import { SCHOOL_BRAND_TEXT } from './schoolBrandText';

export interface SchoolBrand {
  code: 'primary' | 'secondary';
  name: string;
  shortName: string;
  motto: string;
  logo: number; // require() result
  address: string;
  phone: string; // comma-separated if more than one number
}

export const SCHOOL_BRANDS: Record<string, SchoolBrand> = {
  secondary: {
    ...SCHOOL_BRAND_TEXT.secondary,
    logo: require('../assets/branding/logo-secondary-model-college.png'),
  },
  primary: {
    ...SCHOOL_BRAND_TEXT.primary,
    logo: require('../assets/branding/logo-primary-nur-pry.png'),
  },
};

/** Returns the brand for a school_code, or null if it doesn't map to a known school (e.g. admin with no school_code). */
export function getSchoolBrand(schoolCode?: string | null): SchoolBrand | null {
  if (!schoolCode) return null;
  return SCHOOL_BRANDS[schoolCode] ?? null;
}
