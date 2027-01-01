import type { Coordinate } from "places-shared/geo";
import { PolylineCodec } from "places-shared/track";
import { sampleTrace, formatProviderResponseShapeError, mapTravelMode, shouldSendTimestamps, type SnapMatchedEdge, type SnapRequest, type SnapResult, type SnappedPoint, type TraceEdge } from "places-shared/services";
import { parseShortDistanceAsMeters } from "places-shared/settings";
import type { UnitsSystem } from "places-shared/units";
import { arrayOf, isFiniteNumber, isText, optional, shape, isRecord, parseJson } from "places-shared/utils";

export const VALHALLA_MAX_SHAPE_POINTS = 1500;

const number = optional(isFiniteNumber);
const text = optional(isText);

export const isTraceResponse = shape({
  shape: text,
  matched_points: optional(arrayOf(shape({ lat: number, lon: number, type: text, edge_index: number }))),
  edges: optional(arrayOf(shape({
    names: optional(arrayOf(isText)), length: number, use: text, surface: text, road_class: text,
    begin_shape_index: number, end_shape_index: number,
  }))),
});

export interface ValhallaTraceEdge {
  names?: string[];
  length?: number;
  use?: string;
  surface?: string;
  road_class?: string;
  begin_shape_index?: number;
  end_shape_index?: number;
}

export const VALHALLA_TRACE_EDGE_ATTRIBUTES = ["edge.names", "edge.length", "edge.use", "edge.surface", "edge.road_class", "edge.begin_shape_index", "edge.end_shape_index", "shape"] as const;

export const VALHALLA_MATCH_FAILURE_CODES = new Set([442, 443, 444]);

export function downsampleTrackForTrace(coordinates: Coordinate[], maxPoints = VALHALLA_MAX_SHAPE_POINTS): Coordinate[] {
  return sampleTrace(coordinates, maxPoints);
}

export function toTraceEdges(edges: readonly ValhallaTraceEdge[]): TraceEdge[] {
  return edges.map(edge => ({ names: edge.names, lengthKm: edge.length, use: edge.use, surface: edge.surface, roadClass: edge.road_class, beginShapeIndex: edge.begin_shape_index, endShapeIndex: edge.end_shape_index }));
}

export function valhallaErrorFromBody(providerLabel: string, status: number, body: string): Error {
  const parsed = parseJson(body);

  if (isRecord(parsed) && typeof parsed.error_code === 'number' && VALHALLA_MATCH_FAILURE_CODES.has(parsed.error_code)) {
    return new Error("Track has sections away from mapped paths and could not be matched; way names are unavailable.");
  }

  const detail = isRecord(parsed) && typeof parsed.error === 'string' ? parsed.error : body;

  return new Error(`${providerLabel} trace_attributes failed (${status})${detail ? `: ${detail.slice(0, 300)}` : ""}`);
}

const REQUIRED_TRACE_ATTRIBUTES = ['matched.point', 'matched.type', 'matched.edge_index', 'shape'] as const;
const TRACE_OPTION_DISTANCE_KEYS = new Set(['search_radius', 'gps_accuracy', 'breakage_distance', 'interpolation_distance']);

export function normalizeTraceOptions(traceOptions: Record<string, unknown> | undefined, units: UnitsSystem): Record<string, unknown> | undefined {
  if (!traceOptions || Object.keys(traceOptions).length === 0) return undefined;
  const normalized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(traceOptions)) {
    if (!TRACE_OPTION_DISTANCE_KEYS.has(key)) {
      normalized[key] = value;
      continue;
    }

    const meters = parseShortDistanceAsMeters(value, units);

    normalized[key] = meters === undefined ? value : Number(Number(meters).toFixed(3));
  }

  return normalized;
}

function toEpochSeconds(time: Date): number {
  return Math.round(time.getTime() / 1000);
}

export function buildValhallaTraceBody(request: SnapRequest, costings: { walk: string; bike: string; drive: string }): Record<string, unknown> {
  const costing: string = request.costing ?? mapTravelMode(request.mode, costings);
  const sendTimes = shouldSendTimestamps(request);

  return {
    shape: request.points.map((point) => ({
      lat: point.latitude,
      lon: point.longitude,
      ...(request.radiusMeters !== undefined ? { radius: request.radiusMeters } : {}),
      ...(sendTimes && point.time ? { time: toEpochSeconds(point.time) } : {}),
    })),
    costing,
    shape_match: request.shapeMatch ?? 'map_snap',
    ...(request.costingOptions && Object.keys(request.costingOptions).length > 0
      ? { costing_options: { [costing]: request.costingOptions } }
      : {}),
    ...(() => {
      const traceOptions = normalizeTraceOptions(request.traceOptions, request.units);

      return traceOptions ? { trace_options: traceOptions } : {};
    })(),
    ...buildAttributeFilter(request.wayDetails ? VALHALLA_TRACE_EDGE_ATTRIBUTES : undefined),
  };
}

export function buildAttributeFilter(attributes: readonly string[] | undefined): Record<string, unknown> {
  if (!attributes?.length) return {};
  const requested = new Set<string>([...REQUIRED_TRACE_ATTRIBUTES, ...attributes]);

  return { filters: { attributes: [...requested], action: 'include' } };
}

export interface ValhallaMatchedPoint {
  lat?: number;
  lon?: number;
  type?: string;
  edge_index?: number;
}

export interface SnapResultInput {
  provider: string;
  request: SnapRequest;
  matched: ValhallaMatchedPoint[] | undefined;
  encodedShape?: string;
  edges?: ValhallaTraceEdge[];
}

export function toSnapResult(input: SnapResultInput): SnapResult {
  const { provider, request, matched } = input;

  if (!Array.isArray(matched) || matched.length !== request.points.length) {
    throw new Error(formatProviderResponseShapeError({
      provider,
      operation: 'snap',
      expected: 'matched points',
      expectedCount: request.points.length,
      receivedCount: Array.isArray(matched) ? matched.length : 0,
      requestSummary: `${request.mode}, ${request.points.length} points`,
    }));
  }

  return {
    points: matched.map((point, index) => toSnappedOrOriginal(point, request.points[index])),
    geometry: decodeMatchedShape(input.encodedShape),
    edges: toMatchedEdges(input.edges),
  };
}

function toMatchedEdges(edges: ValhallaTraceEdge[] | undefined): SnapMatchedEdge[] | undefined {
  if (!Array.isArray(edges) || edges.length === 0) return undefined;

  return edges.map(edge => ({
    names: Array.isArray(edge.names) && edge.names.length > 0 ? edge.names : undefined,
    surface: edge.surface,
    roadClass: edge.road_class,
    use: edge.use,
  }));
}

function toSnappedOrOriginal(matched: ValhallaMatchedPoint, original: Coordinate): SnappedPoint {
  const { lat, lon } = matched;

  if (matched.type === 'unmatched' || lat === undefined || lon === undefined || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { latitude: original.latitude, longitude: original.longitude, snapped: false };
  }

  return {
    latitude: lat,
    longitude: lon,
    snapped: true,
    ...(matched.edge_index !== undefined ? { edgeIndex: matched.edge_index } : {}),
  };
}

function decodeMatchedShape(encoded: string | undefined): Coordinate[] | undefined {
  if (!encoded) return undefined;
  const decoded = PolylineCodec.decode(encoded, 6);

  return decoded.length > 0 ? decoded : undefined;
}
