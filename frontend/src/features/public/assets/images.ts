export interface CivicImageAsset {
  url: string;
  alt: string;
}

export const CIVIC_IMAGES: Record<string, CivicImageAsset> = {
  heroCity: {
    url: 'https://images.unsplash.com/photo-1449824913935-59a10b8d2000?auto=format&fit=crop&w=1400&q=80',
    alt: 'Clean modern urban street and community infrastructure',
  },
  roadDamage: {
    url: 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=900&q=80',
    alt: 'Asphalt road surface requiring maintenance and repair',
  },
  wasteManagement: {
    url: 'https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=900&q=80',
    alt: 'Municipal waste collection and recycling bins on a city street',
  },
  streetlight: {
    url: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=900&q=80',
    alt: 'Urban street lighting illuminating a city avenue at dusk',
  },
  waterLeakage: {
    url: 'https://images.unsplash.com/photo-1584438784894-089d6a62b8fa?auto=format&fit=crop&w=900&q=80',
    alt: 'Water pipe and municipal water infrastructure',
  },
  drainage: {
    url: 'https://images.unsplash.com/photo-1518391846015-55a9cc003b25?auto=format&fit=crop&w=900&q=80',
    alt: 'City street drainage and stormwater infrastructure after rain',
  },
  publicInfrastructure: {
    url: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=80',
    alt: 'Public civic buildings and shared urban facilities',
  },
  communityCitizens: {
    url: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=900&q=80',
    alt: 'Community members collaborating in a neighborhood',
  },
  communityVolunteers: {
    url: 'https://images.unsplash.com/photo-1559027615-cd4628902d4a?auto=format&fit=crop&w=900&q=80',
    alt: 'Volunteers working together on a local neighborhood cleanup',
  },
  fieldWorkers: {
    url: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=900&q=80',
    alt: 'Municipal field workers inspecting and repairing public infrastructure',
  },
  administrators: {
    url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=900&q=80',
    alt: 'Operations coordinator reviewing municipal service assignments',
  },
  aboutCommunity: {
    url: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1200&q=80',
    alt: 'Citizens and planners collaborating on neighborhood improvements',
  },
  ctaNeighborhood: {
    url: 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=1400&q=80',
    alt: 'Aerial view of a connected, well-maintained city neighborhood',
  },
};
