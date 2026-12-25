import type { Coordinate } from "places-shared/geo";
import type { IPlaceExtensionSettings } from "places-shared/settings";
import { type ITrackMatchService, type TrackMatchOptions, type TrackMatchResult, aggregateTraceEdges } from "places-shared/services";
import { type ValhallaTraceEdge, downsampleTrackForTrace, toTraceEdges, VALHALLA_TRACE_EDGE_ATTRIBUTES } from "places-valhalla/core";
import { km } from "places-shared/units";
import { PolylineCodec } from "places-shared/track";
import { logger } from "places-shared/utils";
import { ValhallaClient } from "./ValhallaClient";

interface TraceAttributesResponse {
  edges?: ValhallaTraceEdge[];
  // Matched-path polyline (precision 6) the edge shape indices refer to.
  shape?: string;
}

export class ValhallaTrackMatchService implements ITrackMatchService {
  readonly providerId = "valhalla";
  readonly displayName = "Valhalla";
  private readonly client: ValhallaClient;

  constructor(settings: IPlaceExtensionSettings, client?: ValhallaClient) {
    this.client = client ?? new ValhallaClient(settings);
  }

  isAvailable(): boolean {
    return true;
  }

  async matchTrack(coordinates: Coordinate[], options: TrackMatchOptions): Promise<TrackMatchResult> {
    if (coordinates.length < 2) {
      return { ways: [], totalLengthKm: km(0), provider: this.providerId };
    }

    const shape = downsampleTrackForTrace(coordinates).map(({ latitude, longitude }) => ({
      lat: latitude,
      lon: longitude,
    }));
    const response = await this.client.postJson<TraceAttributesResponse>("trace_attributes", {
      shape,
      costing: options.costing,
      shape_match: "map_snap",
      units: "km",
      filters: {
        action: "include",
        attributes: VALHALLA_TRACE_EDGE_ATTRIBUTES,
      },
    }, `${options.costing}, ${shape.length} points`);

    const edges = response.edges ?? [];

    logger.scope("Valhalla").debug(`trace_attributes matched ${edges.length} edges from ${shape.length} shape points`);
    const matchedShape = response.shape ? PolylineCodec.decode(response.shape, 6) : undefined;

    return aggregateTraceEdges(toTraceEdges(edges), this.providerId, shape.length, matchedShape);
  }
}
