import { checkedResponse } from 'places-shared/utils';
import { isTraceResponse } from 'places-valhalla/core';
import type { IPlaceExtensionSettings } from "places-shared/settings";
import { type ISnapService, type SnapRequest, type SnapResult, type SnapOptionSupport } from "places-shared/services";
import { ValhallaClient } from "./ValhallaClient";

import { VALHALLA_COSTINGS, buildValhallaTraceBody, toSnapResult } from 'places-valhalla/core';

const VALHALLA_SNAP_SUPPORT: SnapOptionSupport = { costing: true, costingOptions: true, timestamps: true, shapeMatch: true, traceOptions: true, wayDetails: true };


export class ValhallaSnapService implements ISnapService {
  private readonly client: ValhallaClient;

  constructor(settings: IPlaceExtensionSettings, client?: ValhallaClient) {
    this.client = client ?? new ValhallaClient(settings);
  }

  getProviderName(): string {
    return "valhalla";
  }

  getOptionSupport(): SnapOptionSupport {
    return VALHALLA_SNAP_SUPPORT;
  }

  async snapPoints(request: SnapRequest): Promise<SnapResult> {
    const body = buildValhallaTraceBody(request, VALHALLA_COSTINGS);
    const response = checkedResponse(await this.client.postJson("trace_attributes", body, `${request.mode}, ${request.points.length} points`), isTraceResponse, 'Valhalla');

    return toSnapResult({
      provider: "Valhalla",
      request,
      matched: response.matched_points,
      encodedShape: response.shape,
      edges: response.edges,
    });
  }
}
