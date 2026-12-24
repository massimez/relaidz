import { ValidationError } from "../core/errors.ts";
import type {
  AdapterRuntimeOptions,
  CarrierAdapter,
  CarrierId,
} from "../core/types.ts";
import type { EcomConfig } from "./ecom/ecom.ts";
import { EcomAdapter } from "./ecom/ecom.ts";
import type { EcotrackConfig, EcotrackPresetId } from "./ecotrack/ecotrack.ts";
import { ECOTRACK_PRESETS, EcotrackAdapter } from "./ecotrack/ecotrack.ts";
import type { ElogistiaConfig } from "./elogistia/elogistia.ts";
import { ElogistiaAdapter } from "./elogistia/elogistia.ts";
import type { MaystroConfig } from "./maystro/maystro.ts";
import { MaystroAdapter } from "./maystro/maystro.ts";
import type { MdmConfig } from "./mdm/mdm.ts";
import { MdmAdapter } from "./mdm/mdm.ts";
import type { NoestConfig } from "./noest/noest.ts";
import { NoestAdapter } from "./noest/noest.ts";
import type { SandboxConfig } from "./sandbox/sandbox.ts";
import { SandboxAdapter } from "./sandbox/sandbox.ts";
import type { YalidineConfig, YalidinePresetId } from "./yalidine/yalidine.ts";
import { YALIDINE_PRESETS, YalidineAdapter } from "./yalidine/yalidine.ts";
import type { ZimouConfig } from "./zimou/zimou.ts";
import { ZimouAdapter } from "./zimou/zimou.ts";
import type {
  ProcolisPresetId,
  ZrExpressConfig,
  ZrExpressLegacyConfig,
} from "./zrexpress/zrexpress.ts";
import { PROCOLIS_PRESETS, ZrExpressAdapter } from "./zrexpress/zrexpress.ts";

export { EcomAdapter, type EcomConfig } from "./ecom/ecom.ts";
export {
  ECOTRACK_PRESETS,
  EcotrackAdapter,
  type EcotrackConfig,
  type EcotrackPresetId,
} from "./ecotrack/ecotrack.ts";
export {
  ElogistiaAdapter,
  type ElogistiaConfig,
} from "./elogistia/elogistia.ts";
export { MaystroAdapter, type MaystroConfig } from "./maystro/maystro.ts";
export { MdmAdapter, type MdmConfig } from "./mdm/mdm.ts";
export { CARRIER_METADATA, getCarrierMetadata } from "./metadata.ts";
export { NoestAdapter, type NoestConfig } from "./noest/noest.ts";
export { SandboxAdapter, type SandboxConfig } from "./sandbox/sandbox.ts";
export {
  YALIDINE_PRESETS,
  YalidineAdapter,
  type YalidineConfig,
  type YalidinePresetId,
} from "./yalidine/yalidine.ts";
export {
  ZimouAdapter,
  type ZimouConfig,
  type ZimouHomeDeliveryTier,
} from "./zimou/zimou.ts";
export {
  PROCOLIS_PRESETS,
  type ProcolisPresetId,
  ZrExpressAdapter,
  type ZrExpressConfig,
  type ZrExpressLegacyConfig,
  type ZrExpressV2Config,
} from "./zrexpress/zrexpress.ts";

export type CarrierConfig =
  | ({ type?: "sandbox" } & SandboxConfig)
  | ({ type?: YalidinePresetId } & YalidineConfig)
  | ({ type?: "zrexpress" | ProcolisPresetId } & ZrExpressConfig)
  | ({ type?: "maystro" } & MaystroConfig)
  | ({ type?: "ecotrack" } & EcotrackConfig)
  | ({ type?: "noest" } & NoestConfig)
  | ({ type?: "ecom" } & EcomConfig)
  | ({ type?: "mdm" } & MdmConfig)
  | ({ type?: "elogistia" } & ElogistiaConfig)
  | ({ type?: "zimou" } & ZimouConfig);

/**
 * Strongly-typed carrier config map for all built-in carriers and white-label presets.
 * Ensures invalid credential shapes (e.g. `{ yalidine: { token: "..." } }`) fail at compile time.
 */
export type KnownCarrierConfigMap = {
  ecom: EcomConfig | CarrierAdapter;
  ecotrack: EcotrackConfig | CarrierAdapter;
  elogistia: ElogistiaConfig | CarrierAdapter;
  maystro: MaystroConfig | CarrierAdapter;
  mdm: MdmConfig | CarrierAdapter;
  noest: NoestConfig | CarrierAdapter;
  sandbox: SandboxConfig | CarrierAdapter;
  zimou: ZimouConfig | CarrierAdapter;
  zrexpress: ZrExpressConfig | CarrierAdapter;
} & Record<YalidinePresetId, YalidineConfig | CarrierAdapter> &
  Record<ProcolisPresetId, ZrExpressLegacyConfig | CarrierAdapter> &
  Record<EcotrackPresetId, EcotrackConfig | CarrierAdapter>;

/**
 * Simple Factory: builds the right CarrierAdapter from a plain config object.
 */
export function createAdapter(
  id: CarrierId,
  config: CarrierConfig,
  runtime?: AdapterRuntimeOptions
): CarrierAdapter {
  const kind = config.type ?? id;
  const merged = { ...runtime, ...config };

  switch (kind) {
    case "sandbox":
      return new SandboxAdapter({ ...(merged as SandboxConfig), id });
    case "zrexpress":
      return new ZrExpressAdapter({ ...(merged as ZrExpressConfig), id });
    case "maystro":
      return new MaystroAdapter(merged as MaystroConfig);
    case "ecotrack":
      return new EcotrackAdapter({ ...(merged as EcotrackConfig), id });
    case "noest":
      return new NoestAdapter(merged as NoestConfig);
    case "ecom":
      return new EcomAdapter(merged as EcomConfig);
    case "mdm":
      return new MdmAdapter(merged as MdmConfig);
    case "elogistia":
      return new ElogistiaAdapter(merged as ElogistiaConfig);
    case "zimou":
      return new ZimouAdapter({ ...(merged as ZimouConfig), id });
    default: {
      if (Object.hasOwn(YALIDINE_PRESETS, kind)) {
        return new YalidineAdapter({
          ...(merged as YalidineConfig),
          id,
          preset: kind as YalidinePresetId,
        });
      }
      if (Object.hasOwn(PROCOLIS_PRESETS, kind)) {
        return new ZrExpressAdapter({
          ...(merged as ZrExpressLegacyConfig),
          id,
          baseUrl:
            (merged as ZrExpressLegacyConfig).baseUrl ??
            PROCOLIS_PRESETS[kind as ProcolisPresetId],
        });
      }
      if (Object.hasOwn(ECOTRACK_PRESETS, kind)) {
        return new EcotrackAdapter({
          ...(merged as EcotrackConfig),
          id,
          preset: kind as EcotrackPresetId,
        });
      }
      throw new ValidationError(
        `Unknown carrier "${id}". Provide a valid built-in carrier or pass a custom CarrierAdapter via relai.register().`
      );
    }
  }
}
