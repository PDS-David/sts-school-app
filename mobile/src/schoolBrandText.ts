// Text-only school identity (no image requires) so Node-based tests and the report
// builders can use it without loading bundled PNG assets.
export interface SchoolBrandText {
  code: 'primary' | 'secondary';
  name: string;
  shortName: string;
  motto: string;
  address: string;
  phone: string; // comma-separated if more than one number
}

export const SCHOOL_BRAND_TEXT: Record<string, SchoolBrandText> = {
  secondary: {
    code: 'secondary',
    name: 'Sow the Seed Model College',
    shortName: 'Model College',
    motto: 'We all shall be taught of God. John 6:45',
    address: 'Olosan Road, Alakia, Ibadan',
    phone: '+2348107551000',
  },
  primary: {
    code: 'primary',
    name: 'Sow the Seed Nursery & Primary School',
    shortName: 'Nursery & Primary',
    motto: 'Growing in Wisdom and finding favour with God and Man. (Luke 2:52)',
    address: 'Olosan Road, Alakia, Ibadan',
    phone: '+2348107551000',
  },
};
