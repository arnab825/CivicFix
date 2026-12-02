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
    url: '/images/civic/streetlight.jpg',
    alt: 'Urban street lighting illuminating a city avenue at dusk',
  },
  waterLeakage: {
    url: '/images/civic/water-leakage.jpg',
    alt: 'Water pipe and municipal water infrastructure leak on street',
  },
  drainage: {
    url: '/images/civic/drainage.jpg',
    alt: 'City street drainage grate and stormwater runoff after rain',
  },
  publicInfrastructure: {
    url: '/images/civic/public-infrastructure.jpg',
    alt: 'Public park bench, pedestrian walkway, and municipal civic plaza',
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
