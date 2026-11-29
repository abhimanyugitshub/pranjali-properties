export const business = {
  name: 'Pranjali Properties',
  phone: '+91 99609 44477',
  phoneHref: 'tel:+919960944477',
  email: 'pranjaliproperties84@gmail.com',
  location: 'Pune, Maharashtra',
  instagram: 'https://www.instagram.com/pranjali_properties_pune/',
  facebook: 'https://www.facebook.com/p/Pranjali-Properties-100094738582905/',
};

export const propertyTypes = [
  { value: 'residential', label: 'Residential' },
  { value: 'commercial', label: 'Commercial' },
] as const;

export const transactions = [
  { value: 'sale', label: 'Buy' },
  { value: 'rent', label: 'Rent' },
  { value: 'lease', label: 'Lease' },
] as const;

export const localities = ['Hadapsar', 'Kharadi', 'Magarpatta', 'Baner', 'Wakad', 'Hinjewadi'];
