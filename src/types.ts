export type Lang = 'ta' | 'en';

export type SafetyCategory =
  | 'street_light'
  | 'busy_crowd'
  | 'safe_haven'
  | 'dark_spot'
  | 'isolated';

export type TravelMode = 'WALK' | 'TWO_WHEELER' | 'DRIVE' | 'TRANSIT';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface SafetyReportDoc {
  id: string;
  ownerId: string;
  authorName: string;
  category: SafetyCategory;
  lightingLevel: number;
  crowdLevel: number;
  areaName: string;
  note: string;
  lat: number;
  lng: number;
  helpfulBy: string[];
  helpfulCount: number;
  createdAt: string;
}

export interface TripCheckinDoc {
  id: string;
  ownerId: string;
  originLabel: string;
  destinationLabel: string;
  travelMode: TravelMode;
  safetyScore: number;
  durationText: string;
  status: 'active' | 'arrived';
  createdAt: string;
}

export interface SafeHavenPlace {
  id: string;
  name: string;
  address: string;
  position: LatLng;
  type: string;
  openNow?: boolean;
}

export interface ScoredRoute {
  index: number;
  encodedPolyline: string;
  distanceMeters: number;
  durationSeconds: number;
  durationText: string;
  distanceText: string;
  description: string;
  safetyScore: number;
  lightingScore: number;
  crowdScore: number;
  positiveHits: number;
  hazardHits: number;
  safeHavenHits: number;
  tag: 'safest' | 'fastest' | 'balanced';
  viewport?: {
    low?: { latitude: number; longitude: number };
    high?: { latitude: number; longitude: number };
  };
}

export interface PlaceSuggestion {
  placeId: string;
  text: string;
}
