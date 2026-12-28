import type { LandingSiteEntity } from './types.js';

export const EARTH_RADIUS_KM = 6371.0088;
export const KM_PER_NM = 1.852;

export type Position2D = [number, number]; // [lon, lat]

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: Position2D[][];
}

export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: Position2D[][][];
}

export type GeoJsonZoneGeometry = GeoJsonPolygon | GeoJsonMultiPolygon;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function haversineDistanceNm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  return haversineDistanceKm(lat1, lon1, lat2, lon2) / KM_PER_NM;
}

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  return haversineDistanceKm(lat1, lon1, lat2, lon2) * 1000;
}

/**
 * Ray-casting point-in-ring test. Coordinates are GeoJSON [lon, lat].
 */
export function pointInRing(lat: number, lon: number, ring: Position2D[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i]![0];
    const yi = ring[i]![1];
    const xj = ring[j]![0];
    const yj = ring[j]![1];

    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi || Number.EPSILON) + xi;
    if (intersect) {
      inside = !inside;
    }
  }
  return inside;
}

export function pointInPolygon(lat: number, lon: number, coordinates: Position2D[][]): boolean {
  if (coordinates.length === 0) return false;
  if (!pointInRing(lat, lon, coordinates[0]!)) return false;
  // Exclude interior holes
  for (let i = 1; i < coordinates.length; i++) {
    if (pointInRing(lat, lon, coordinates[i]!)) return false;
  }
  return true;
}

export function pointInGeometry(lat: number, lon: number, geometry: GeoJsonZoneGeometry): boolean {
  if (geometry.type === 'Polygon') {
    return pointInPolygon(lat, lon, geometry.coordinates);
  }
  return geometry.coordinates.some((poly) => pointInPolygon(lat, lon, poly));
}

function orientation(p: Position2D, q: Position2D, r: Position2D): number {
  const val = (q[1] - p[1]) * (r[0] - q[0]) - (q[0] - p[0]) * (r[1] - q[1]);
  if (Math.abs(val) < 1e-12) return 0;
  return val > 0 ? 1 : 2;
}

function onSegment(p: Position2D, q: Position2D, r: Position2D): boolean {
  return (
    q[0] <= Math.max(p[0], r[0]) + 1e-12 &&
    q[0] >= Math.min(p[0], r[0]) - 1e-12 &&
    q[1] <= Math.max(p[1], r[1]) + 1e-12 &&
    q[1] >= Math.min(p[1], r[1]) - 1e-12
  );
}

function segmentsIntersect(p1: Position2D, q1: Position2D, p2: Position2D, q2: Position2D): boolean {
  const o1 = orientation(p1, q1, p2);
  const o2 = orientation(p1, q1, q2);
  const o3 = orientation(p2, q2, p1);
  const o4 = orientation(p2, q2, q1);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(p1, p2, q1)) return true;
  if (o2 === 0 && onSegment(p1, q2, q1)) return true;
  if (o3 === 0 && onSegment(p2, p1, q2)) return true;
  if (o4 === 0 && onSegment(p2, q1, q2)) return true;
  return false;
}

function isValidRing(ring: unknown): ring is Position2D[] {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  for (const pt of ring) {
    if (!Array.isArray(pt) || pt.length < 2) return false;
    const [lon, lat] = pt;
    if (
      typeof lon !== 'number' ||
      typeof lat !== 'number' ||
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      lon < -180 ||
      lon > 180 ||
      lat < -90 ||
      lat > 90
    ) {
      return false;
    }
  }
  const first = ring[0] as Position2D;
  const last = ring[ring.length - 1] as Position2D;
  if (first[0] !== last[0] || first[1] !== last[1]) {
    return false;
  }

  // Self-intersection check on non-adjacent edges (catches bow-tie / figure-8)
  const edgeCount = ring.length - 1;
  for (let i = 0; i < edgeCount; i++) {
    const a1 = ring[i] as Position2D;
    const a2 = ring[i + 1] as Position2D;
    for (let j = i + 1; j < edgeCount; j++) {
      if (j === i || j === i + 1 || (i === 0 && j === edgeCount - 1)) continue;
      const b1 = ring[j] as Position2D;
      const b2 = ring[j + 1] as Position2D;
      if (segmentsIntersect(a1, a2, b1, b2)) {
        return false;
      }
    }
  }
  return true;
}

export function validateAndNormalizeZoneGeometry(raw: unknown): GeoJsonMultiPolygon | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { type?: unknown; coordinates?: unknown };
  if (obj.type === 'Polygon') {
    if (!Array.isArray(obj.coordinates) || obj.coordinates.length === 0) return null;
    if (!obj.coordinates.every(isValidRing)) return null;
    return {
      type: 'MultiPolygon',
      coordinates: [obj.coordinates as Position2D[][]],
    };
  }
  if (obj.type === 'MultiPolygon') {
    if (!Array.isArray(obj.coordinates) || obj.coordinates.length === 0) return null;
    for (const poly of obj.coordinates) {
      if (!Array.isArray(poly) || poly.length === 0) return null;
      if (!poly.every(isValidRing)) return null;
    }
    return {
      type: 'MultiPolygon',
      coordinates: obj.coordinates as Position2D[][][],
    };
  }
  return null;
}

export function distanceToClosestLandingSiteNm(
  lat: number,
  lon: number,
  landingSites: LandingSiteEntity[],
): number {
  if (landingSites.length === 0) return Number.POSITIVE_INFINITY;
  let minDist = Number.POSITIVE_INFINITY;
  for (const site of landingSites) {
    const d = haversineDistanceNm(lat, lon, site.latitude, site.longitude);
    if (d < minDist) minDist = d;
  }
  return minDist;
}
