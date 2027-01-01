import type { Coordinate } from "places-shared/geo";
import { type SnapRequest, type SnapResult, type TraceEdge } from "places-shared/services";
import type { UnitsSystem } from "places-shared/units";
export declare const VALHALLA_MAX_SHAPE_POINTS = 1500;
export declare const isTraceResponse: (value: unknown) => value is {
    shape: string | undefined;
    matched_points: {
        lat: number | undefined;
        lon: number | undefined;
        type: string | undefined;
        edge_index: number | undefined;
    }[] | undefined;
    edges: {
        names: string[] | undefined;
        length: number | undefined;
        use: string | undefined;
        surface: string | undefined;
        road_class: string | undefined;
        begin_shape_index: number | undefined;
        end_shape_index: number | undefined;
    }[] | undefined;
};
export interface ValhallaTraceEdge {
    names?: string[];
    length?: number;
    use?: string;
    surface?: string;
    road_class?: string;
    begin_shape_index?: number;
    end_shape_index?: number;
}
export declare const VALHALLA_TRACE_EDGE_ATTRIBUTES: readonly ["edge.names", "edge.length", "edge.use", "edge.surface", "edge.road_class", "edge.begin_shape_index", "edge.end_shape_index", "shape"];
export declare const VALHALLA_MATCH_FAILURE_CODES: Set<number>;
export declare function downsampleTrackForTrace(coordinates: Coordinate[], maxPoints?: number): Coordinate[];
export declare function toTraceEdges(edges: readonly ValhallaTraceEdge[]): TraceEdge[];
export declare function valhallaErrorFromBody(providerLabel: string, status: number, body: string): Error;
export declare function normalizeTraceOptions(traceOptions: Record<string, unknown> | undefined, units: UnitsSystem): Record<string, unknown> | undefined;
export declare function buildValhallaTraceBody(request: SnapRequest, costings: {
    walk: string;
    bike: string;
    drive: string;
}): Record<string, unknown>;
export declare function buildAttributeFilter(attributes: readonly string[] | undefined): Record<string, unknown>;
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
export declare function toSnapResult(input: SnapResultInput): SnapResult;
