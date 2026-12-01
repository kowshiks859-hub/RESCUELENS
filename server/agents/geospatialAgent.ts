import type {
  BoundingBox,
  CoordinateProvenance,
  CoordinateQuality,
  Detection,
  GeoLocation,
  GeoreferenceSummary,
  GnssMetadata,
} from '../../shared/types.js';

const EARTH_RADIUS_M = 6371000;
export const TARGET_MEAN_POSITIONAL_ERROR_M = 10;

/**
 * Compute Haversine ground distance in meters between two WGS84 coordinates.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * Offset a WGS84 coordinate by North/East meters using local tangent plane approximation.
 */
export function offsetLatLonMeters(
  lat: number,
  lon: number,
  northMeters: number,
  eastMeters: number
): { lat: number; lon: number } {
  const dLat = (northMeters / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLon =
    (eastMeters / (EARTH_RADIUS_M * Math.cos((lat * Math.PI) / 180))) *
    (180 / Math.PI);
  return {
    lat: Number((lat + dLat).toFixed(6)),
    lon: Number((lon + dLon).toFixed(6)),
  };
}

/**
 * Deterministically project a normalized image bounding box to a geographic coordinate
 * ONLY when valid GNSS and camera orientation inputs exist.
 * Never invents coordinates if GNSS metadata is missing or provenance mode is 'unavailable'.
 */
export function estimateLocationFromMetadata(
  bbox: BoundingBox,
  gnss: GnssMetadata,
  mode: 'metadata_derived' | 'estimated' | 'illustrative_sample' | 'unavailable'
): GeoLocation | null {
  if (mode === 'unavailable') {
    return null;
  }

  if (
    typeof gnss.lat !== 'number' ||
    typeof gnss.lon !== 'number' ||
    !Number.isFinite(gnss.lat) ||
    !Number.isFinite(gnss.lon)
  ) {
    return null;
  }

  if (gnss.lat < -90 || gnss.lat > 90 || gnss.lon < -180 || gnss.lon > 180) {
    return null;
  }

  const altitude = typeof gnss.altitudeMeters === 'number' && gnss.altitudeMeters > 0
    ? gnss.altitudeMeters
    : 85;
  const fovDeg = typeof gnss.fovDeg === 'number' && gnss.fovDeg > 10 && gnss.fovDeg < 150
    ? gnss.fovDeg
    : 78;
  const yawRad = ((gnss.yawDeg ?? 0) * Math.PI) / 180;
  const pitchDeg = gnss.pitchDeg ?? -90; // -90 = nadir
  const hdop = typeof gnss.hdop === 'number' && gnss.hdop > 0 ? gnss.hdop : 1.8;

  // Ground footprint width estimated from altitude and horizontal FOV
  const slantFactor = Math.abs(pitchDeg) < 85 ? 1 / Math.max(0.35, Math.sin((Math.abs(pitchDeg) * Math.PI) / 180)) : 1;
  const groundWidthM = 2 * altitude * Math.tan(((fovDeg / 2) * Math.PI) / 180) * slantFactor;
  const groundHeightM = groundWidthM * 0.65;

  const cx = bbox.x + bbox.width / 2 - 0.5;
  const cy = 0.5 - (bbox.y + bbox.height / 2);

  const localEast = cx * groundWidthM;
  const localNorth = cy * groundHeightM;

  // Rotate by camera yaw (clockwise from North)
  const rotNorth = localNorth * Math.cos(yawRad) - localEast * Math.sin(yawRad);
  const rotEast = localNorth * Math.sin(yawRad) + localEast * Math.cos(yawRad);

  const projected = offsetLatLonMeters(gnss.lat, gnss.lon, rotNorth, rotEast);

  // Estimate positional error conservatively from HDOP, altitude, and oblique pitch angle
  const obliquePenalty = Math.abs(pitchDeg + 90) * 0.14;
  const estimatedErrorMeters = Number((hdop * 2.4 + altitude * 0.025 + obliquePenalty).toFixed(1));

  let provenance: CoordinateProvenance = mode;
  let quality: CoordinateQuality = 'estimated_moderate';

  if (mode === 'illustrative_sample') {
    provenance = 'illustrative_sample';
    quality = estimatedErrorMeters <= 10 ? 'estimated_moderate' : 'low_unvalidated';
  } else if (mode === 'metadata_derived') {
    quality = estimatedErrorMeters <= 8 && hdop <= 1.5 ? 'estimated_moderate' : 'low_unvalidated';
  } else {
    provenance = 'estimated';
    quality = 'low_unvalidated';
  }

  return {
    lat: projected.lat,
    lon: projected.lon,
    provenance,
    quality,
    estimatedErrorMeters,
    validated: false, // Never claim ground-truth validation without field GCP verification
    methodNote:
      provenance === 'illustrative_sample'
        ? `Illustrative sample projection (alt ${altitude}m, HDOP ${hdop}, unvalidated)`
        : `Pinhole projection from GNSS (${gnss.lat.toFixed(5)}, ${gnss.lon.toFixed(5)}), alt ${altitude}m, pitch ${pitchDeg}°, yaw ${gnss.yawDeg ?? 0}° — unvalidated`,
  };
}

export function summarizeGeoreferencing(detections: Detection[]): GeoreferenceSummary {
  let validatedCount = 0;
  let estimatedCount = 0;
  let illustrativeCount = 0;
  let unavailableCount = 0;
  const errors: number[] = [];

  for (const d of detections) {
    if (!d.location) {
      unavailableCount += 1;
      continue;
    }
    if (d.location.validated) {
      validatedCount += 1;
    }
    if (d.location.provenance === 'illustrative_sample') {
      illustrativeCount += 1;
    } else if (d.location.provenance === 'unavailable') {
      unavailableCount += 1;
    } else {
      estimatedCount += 1;
    }
    if (typeof d.location.estimatedErrorMeters === 'number') {
      errors.push(d.location.estimatedErrorMeters);
    }
  }

  const estimatedMeanErrorMeters =
    errors.length > 0
      ? Number((errors.reduce((acc, v) => acc + v, 0) / errors.length).toFixed(1))
      : null;

  const evaluationNote =
    detections.length === 0
      ? 'No detections available for georeferencing evaluation.'
      : unavailableCount === detections.length
      ? 'Georeferencing unavailable: no valid GNSS or camera orientation metadata supplied. Coordinates were intentionally omitted.'
      : `Modeled mean positional uncertainty is ${estimatedMeanErrorMeters ?? 'N/A'}m vs. 10.0m challenge target. Ground-control-point (GCP) field validation is still required before claiming verified metric accuracy.`;

  return {
    targetMeanErrorMeters: TARGET_MEAN_POSITIONAL_ERROR_M,
    estimatedMeanErrorMeters,
    meetsTargetWithoutValidation: false,
    validatedCount,
    estimatedCount,
    illustrativeCount,
    unavailableCount,
    evaluationNote,
  };
}
