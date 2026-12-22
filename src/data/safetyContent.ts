import type { Lang, SafetyCategory, TravelMode } from '../types';

export const DEFAULT_CENTER = { lat: 13.0827, lng: 80.2707 }; // Chennai

export const CATEGORY_META: Record<
  SafetyCategory,
  {
    ta: string;
    en: string;
    descTa: string;
    descEn: string;
    color: string;
    bg: string;
    border: string;
    positive: boolean;
  }
> = {
  street_light: {
    ta: 'நல்ல தெருவிளக்கு',
    en: 'Well-Lit Street',
    descTa: 'தெளிவான LED வெளிச்சம் உள்ள பாதுகாப்பான சாலை',
    descEn: 'Bright, working street lamps along this stretch',
    color: '#F59E0B',
    bg: 'bg-amber-500/15',
    border: 'border-amber-400/35',
    positive: true,
  },
  busy_crowd: {
    ta: 'மக்கள் நடமாட்டம்',
    en: 'Active Crowd',
    descTa: 'கடைகள் திறந்திருக்கும், மக்கள் நடமாட்டம் உள்ள பகுதி',
    descEn: 'Open shops, commuters, and steady footfall',
    color: '#10B981',
    bg: 'bg-emerald-500/15',
    border: 'border-emerald-400/35',
    positive: true,
  },
  safe_haven: {
    ta: 'பாதுகாப்பு / CCTV',
    en: 'Security / CCTV',
    descTa: 'காவல் உதவி, CCTV அல்லது 24/7 காவலர் உள்ள இடம்',
    descEn: 'Police booth, active CCTV, or 24/7 security presence',
    color: '#38BDF8',
    bg: 'bg-sky-500/15',
    border: 'border-sky-400/35',
    positive: true,
  },
  dark_spot: {
    ta: 'விளக்கு இல்லா இருள்',
    en: 'Broken / Dark Spot',
    descTa: 'தெருவிளக்கு எரியாத இருட்டான பகுதி',
    descEn: 'Broken street lamp or unlit dark stretch',
    color: '#EF4444',
    bg: 'bg-red-500/15',
    border: 'border-red-400/35',
    positive: false,
  },
  isolated: {
    ta: 'ஆள்நடமாட்டம் இல்லை',
    en: 'Isolated Area',
    descTa: 'இரவில் ஆள்நடமாட்டம் குறைந்த வெறிச்சோடிய வழி',
    descEn: 'Quiet, isolated stretch with very low foot traffic',
    color: '#F97316',
    bg: 'bg-orange-500/15',
    border: 'border-orange-400/35',
    positive: false,
  },
};

export const TRAVEL_MODE_LABELS: Record<TravelMode, { ta: string; en: string }> = {
  WALK: { ta: 'நடை', en: 'Walk' },
  TWO_WHEELER: { ta: 'இருசக்கர வாகனம்', en: '2-Wheeler' },
  DRIVE: { ta: 'கார் / ஆட்டோ', en: 'Car / Cab' },
  TRANSIT: { ta: 'பஸ் / மெட்ரோ', en: 'Transit' },
};

export const SOS_HELPLINES: {
  id: string;
  phone: string;
  nameTa: string;
  nameEn: string;
  descTa: string;
  descEn: string;
}[] = [
  {
    id: '112',
    phone: '112',
    nameTa: 'தேசிய அவசர உதவி (112)',
    nameEn: 'National Emergency (112)',
    descTa: 'உடனடி காவல் & அவசர மீட்பு',
    descEn: 'Immediate Police & Emergency Dispatch',
  },
  {
    id: '1091',
    phone: '1091',
    nameTa: 'பெண்கள் பாதுகாப்பு உதவி (1091)',
    nameEn: 'Women Helpline (1091)',
    descTa: '24/7 பெண்கள் பாதுகாப்புப் பிரிவு',
    descEn: '24/7 Dedicated Women Safety Desk',
  },
  {
    id: '181',
    phone: '181',
    nameTa: 'தமிழ்நாடு பெண்கள் உதவி (181)',
    nameEn: 'TN Women Support (181)',
    descTa: 'இலவச 24/7 ஆலோசனை & உதவி',
    descEn: '24/7 Free Support & Rescue Guidance',
  },
  {
    id: '100',
    phone: '100',
    nameTa: 'காவல் கட்டுப்பாட்டு அறை (100)',
    nameEn: 'Police Control Room (100)',
    descTa: 'அருகிலுள்ள ரோந்துக் காவலர் உதவி',
    descEn: 'Nearest Patrol Dispatch',
  },
];

export const QUICK_HUBS: Record<
  Lang,
  { name: string; origin: string; destination: string; center: { lat: number; lng: number } }[]
> = {
  ta: [
    {
      name: 'தி. நகர் → அண்ணா நகர்',
      origin: 'T. Nagar Bus Terminus, Chennai',
      destination: 'Anna Nagar Tower Park, Chennai',
      center: { lat: 13.065, lng: 80.22 },
    },
    {
      name: 'வேளச்சேரி → அடையாறு',
      origin: 'Velachery MRTS Station, Chennai',
      destination: 'Adyar Depot, Chennai',
      center: { lat: 12.99, lng: 80.24 },
    },
  ],
  en: [
    {
      name: 'T. Nagar → Anna Nagar',
      origin: 'T. Nagar Bus Terminus, Chennai',
      destination: 'Anna Nagar Tower Park, Chennai',
      center: { lat: 13.065, lng: 80.22 },
    },
    {
      name: 'Velachery → Adyar',
      origin: 'Velachery MRTS Station, Chennai',
      destination: 'Adyar Depot, Chennai',
      center: { lat: 12.99, lng: 80.24 },
    },
  ],
};
