export const CROP_MEDIA: Record<string, { photo: string; emoji: string; color: string; badgeColor: string }> = {
  tomato: {
    photo: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80',
    emoji: '🍅',
    color: '#e11d48',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  tomatoes: {
    photo: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80',
    emoji: '🍅',
    color: '#e11d48',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  rice: {
    photo: 'https://images.unsplash.com/photo-1536657464919-892534f60d6e?auto=format&fit=crop&w=800&q=80',
    emoji: '🌾',
    color: '#eab308',
    badgeColor: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  paddy: {
    photo: 'https://images.unsplash.com/photo-1536657464919-892534f60d6e?auto=format&fit=crop&w=800&q=80',
    emoji: '🌾',
    color: '#eab308',
    badgeColor: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  onion: {
    photo: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
    emoji: '🧅',
    color: '#9333ea',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  onions: {
    photo: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
    emoji: '🧅',
    color: '#9333ea',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  potato: {
    photo: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80',
    emoji: '🥔',
    color: '#b45309',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
  },
  potatoes: {
    photo: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80',
    emoji: '🥔',
    color: '#b45309',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
  },
  chili: {
    photo: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=800&q=80',
    emoji: '🌶️',
    color: '#dc2626',
    badgeColor: 'bg-red-100 text-red-800 border-red-200',
  },
  carrot: {
    photo: 'https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?auto=format&fit=crop&w=800&q=80',
    emoji: '🥕',
    color: '#ea580c',
    badgeColor: 'bg-orange-100 text-orange-800 border-orange-200',
  },
  wheat: {
    photo: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
    emoji: '🌾',
    color: '#d97706',
    badgeColor: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  },
};

export const FARM_HERO_BG =
  'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1600&q=80';

export const FARMER_AVATAR =
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80';

export function getCropMedia(cropName?: string) {
  if (!cropName) {
    return {
      photo: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=800&q=80',
      emoji: '🌱',
      color: '#15803d',
      badgeColor: 'bg-green-100 text-green-800 border-green-200',
    };
  }
  const key = cropName.toLowerCase().trim();
  return (
    CROP_MEDIA[key] || {
      photo: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=800&q=80',
      emoji: '🌱',
      color: '#15803d',
      badgeColor: 'bg-green-100 text-green-800 border-green-200',
    }
  );
}
