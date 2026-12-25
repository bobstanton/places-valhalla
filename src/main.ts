import { App, Plugin } from "obsidian";
import type { IPlaceExtensionSettings, IPlacesExtensionHostSettings } from "places-shared/settings";
import { type ExtensionSettingsGroup, type IPlacePluginExtension, type IPlacePluginExtensionExports, PLACES_EXTENSION_API_VERSION, registerPlaceExtensionLifecycle } from "places-shared/obsidian/services";
import { scalarToString, configureRequestLogging } from "places-shared/utils";
import { baseUrlSettingItem } from "places-shared/obsidian/ui";
import { PROVIDER_ICON } from "./provider-icon";
import { DEFAULT_VALHALLA_BASE_URL } from "./ValhallaClient";
import { ValhallaElevationService } from "./ValhallaElevationService";
import { ValhallaRouteOverlayService } from "./ValhallaRouteOverlayService";
import { ValhallaSnapService } from "./ValhallaSnapService";
import { ValhallaTrackMatchService } from "./ValhallaTrackMatchService";

const DEFAULT_SETTINGS: IPlaceExtensionSettings = {
  baseUrl: DEFAULT_VALHALLA_BASE_URL,
};

export default class ValhallaPlugin extends Plugin implements IPlacePluginExtension {
  readonly settingsDefaults = DEFAULT_SETTINGS;
  override onload(): void {
    registerPlaceExtensionLifecycle(this, PROVIDER_ICON);
  }

  getPlaceExports(_app: App, extensionSettings: IPlaceExtensionSettings, mainSettings: IPlacesExtensionHostSettings): IPlacePluginExtensionExports {
    configureRequestLogging(mainSettings.developerMode);

    return {
      apiVersion: PLACES_EXTENSION_API_VERSION,
      providers: [{
        name: "valhalla",
        elevation: new ValhallaElevationService(extensionSettings),
        trackMatch: new ValhallaTrackMatchService(extensionSettings),
        routeOverlay: new ValhallaRouteOverlayService(extensionSettings),
        snap: new ValhallaSnapService(extensionSettings),
      }],
      settingsGroup: this.settingsGroup(extensionSettings),
    };
  }

  private settingsGroup(settings: IPlaceExtensionSettings): ExtensionSettingsGroup {
    return {
      heading: "Valhalla",
      reloadOn: ["baseUrl"],
      displayValue: () => settings.baseUrl === DEFAULT_VALHALLA_BASE_URL ? "Public service" : "Custom service",
      items: [baseUrlSettingItem(DEFAULT_VALHALLA_BASE_URL)],
      setValue: (key, value) => {
        const text = scalarToString(value).trim();

        settings[key] = key === "baseUrl" ? text || DEFAULT_VALHALLA_BASE_URL : text;
      },
    };
  }
}
