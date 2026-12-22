import type { LatLng, SafeHavenPlace, SafetyReportDoc, ScoredRoute } from '../types';

/** Decode Google Encoded Polyline without requiring external libraries */
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let b: number;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

export function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function samplePath(points: LatLng[], maxSamples = 30): LatLng[] {
  if (points.length <= maxSamples) return points;
  const step = Math.max(1, Math.floor(points.length / maxSamples));
  const out: LatLng[] = [];
  for (let i = 0; i < points.length; i += step) out.push(points[i]);
  return out;
}

export function parseDurationSeconds(dur?: string): number {
  if (!dur) return 0;
  const match = dur.match(/^(\d+(?:\.\d+)?)s$/);
  return match ? Math.round(Number(match[1])) : 0;
}

export function formatDuration(seconds: number, isTa: boolean): string {
  if (seconds <= 0) return '—';
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return isTa ? `${mins} நிமிடம்` : `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return isTa ? `${hrs} மணி ${rem} நிமி` : `${hrs}h ${rem}m`;
}

export function formatDistance(meters: number, isTa: boolean): string {
  if (meters < 1000) return isTa ? `${Math.round(meters)} மீ` : `${Math.round(meters)} m`;
  return isTa ? `${(meters / 1000).toFixed(1)} கி.மீ` : `${(meters / 1000).toFixed(1)} km`;
}

interface RawRoute {
  distanceMeters?: number;
  duration?: string;
  description?: string;
  polyline?: { encodedPolyline?: string };
  viewport?: ScoredRoute['viewport'];
}

export function scoreRoutes(
  rawRoutes: RawRoute[],
  reports: SafetyReportDoc[],
  safeHavens: SafeHavenPlace[],
  isTa: boolean
): ScoredRoute[] {
  const scored = rawRoutes.map((r, index) => {
    const encoded = r.polyline?.encodedPolyline ?? '';
    const samples = samplePath(decodePolyline(encoded), 28);
    const distanceMeters = r.distanceMeters ?? 0;
    const durationSeconds = parseDurationSeconds(r.duration);

    let positiveHits = 0;
    let hazardHits = 0;
    let safeHavenHits = 0;
    let lightSum = 0;
    let crowdSum = 0;
    let matchedCount = 0;

    for (const rep of reports) {
      const repPos = { lat: rep.lat, lng: rep.lng };
      const near = samples.some((pt) => haversineMeters(pt, repPos) <= 260);
      if (!near) continue;

      matchedCount += 1;
      lightSum += rep.lightingLevel;
      crowdSum += rep.crowdLevel;
      const weight = 1 + Math.min(0.6, rep.helpfulCount * 0.1);

      if (rep.category === 'dark_spot' || rep.category === 'isolated') {
        hazardHits += weight;
      } else {
        positiveHits += weight;
      }
    }

    for (const haven of safeHavens) {
      const near = samples.some((pt) => haversineMeters(pt, haven.position) <= 320);
      if (near) safeHavenHits += 1;
    }

    // Compute baseline lighting, crowd & composite safety score (0-100)
    const avgLight = matchedCount > 0 ? (lightSum / matchedCount) * 20 : 62;
    const avgCrowd = matchedCount > 0 ? (crowdSum / matchedCount) * 20 : 58;

    const lightingScore = Math.round(
      Math.max(18, Math.min(99, avgLight + positiveHits * 4 - hazardHits * 9))
    );
    const crowdScore = Math.round(
      Math.max(15, Math.min(99, avgCrowd + positiveHits * 3 - hazardHits * 8 + safeHavenHits * 3))
    );
    const safetyScore = Math.round(
      Math.max(
        15,
        Math.min(
          99,
          64 + positiveHits * 6 + safeHavenHits * 5 - hazardHits * 11
        )
      )
    );

    return {
      index,
      encodedPolyline: encoded,
      distanceMeters,
      durationSeconds,
      durationText: formatDuration(durationSeconds, isTa),
      distanceText: formatDistance(distanceMeters, isTa),
      description: r.description || (isTa ? `பாதை ${index + 1}` : `Route ${index + 1}`),
      safetyScore,
      lightingScore,
      crowdScore,
      positiveHits: Math.round(positiveHits),
      hazardHits: Math.round(hazardHits),
      safeHavenHits,
      tag: 'balanced' as ScoredRoute['tag'],
      viewport: r.viewport,
    };
  });

  if (scored.length === 0) return [];

  // Identify Safest and Fastest
  let safestIdx = 0;
  let fastestIdx = 0;
  for (let i = 1; i < scored.length; i += 1) {
    if (scored[i].safetyScore > scored[safestIdx].safetyScore) safestIdx = i;
    if (scored[i].durationSeconds < scored[fastestIdx].durationSeconds) fastestIdx = i;
  }

  return scored
    .map((r, i) => ({
      ...r,
      tag:
        i === safestIdx
          ? ('safest' as const)
          : i === fastestIdx
            ? ('fastest' as const)
            : ('balanced' as const),
    }))
    .sort((a, b) => {
      if (a.tag === 'safest') return -1;
      if (b.tag === 'safest') return 1;
      return b.safetyScore - a.safetyScore;
    });
}

export interface RouteProgress {
  closestIndex: number;
  distanceFromRouteMeters: number;
  progressPercent: number;
  remainingMeters: number;
  remainingSeconds: number;
  offRoute: boolean;
  arrived: boolean;
}

export function computeRouteProgress(
  pos: LatLng,
  pathPoints: LatLng[],
  totalDistanceMeters: number,
  totalDurationSeconds: number
): RouteProgress {
  if (pathPoints.length === 0) {
    return {
      closestIndex: 0,
      distanceFromRouteMeters: 0,
      progressPercent: 0,
      remainingMeters: totalDistanceMeters,
      remainingSeconds: totalDurationSeconds,
      offRoute: false,
      arrived: false,
    };
  }

  let closestIndex = 0;
  let minDist = Infinity;
  for (let i = 0; i < pathPoints.length; i += 1) {
    const d = haversineMeters(pos, pathPoints[i]);
    if (d < minDist) {
      minDist = d;
      closestIndex = i;
    }
  }

  const ratio = pathPoints.length > 1 ? closestIndex / (pathPoints.length - 1) : 1;
  const progressPercent = Math.round(Math.max(0, Math.min(100, ratio * 100)));
  const remainingMeters = Math.max(0, Math.round(totalDistanceMeters * (1 - ratio)));
  const remainingSeconds = Math.max(0, Math.round(totalDurationSeconds * (1 - ratio)));
  const distToEnd = haversineMeters(pos, pathPoints[pathPoints.length - 1]);

  return {
    closestIndex,
    distanceFromRouteMeters: Math.round(minDist),
    progressPercent,
    remainingMeters,
    remainingSeconds,
    offRoute: minDist > 120,
    arrived: distToEnd <= 45 || progressPercent >= 99,
  };
}

