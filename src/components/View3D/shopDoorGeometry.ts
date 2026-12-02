import type { View3DSettings } from './view3dTypes';

export interface ShopDoorGeometryLimits {
  topBand: number;
  separatorBand: number;
  transomHeight: number;
  transomFrame: number;
  maxArchRise: number;
  maxTransomHeight: number;
}

/** Shared dimensional limits for the shop transom UI and 3D construction. */
export function getShopDoorGeometryLimits(
  width: number,
  height: number,
  settings: View3DSettings,
): ShopDoorGeometryLimits {
  const trimWidth = Math.max(.001, Math.min(settings.shopCorniceWidth ?? .2, width / 4, height / 5));
  const showCornice = (settings.shopCorniceStyle ?? 'legacy') !== 'none';
  const transomVisible = settings.shopTransomVisible !== false;
  const topBand = showCornice && settings.shopTopCornice !== false ? trimWidth : 0;
  const requestedSeparator = transomVisible ? Math.max(0, settings.shopSeparatorHeight ?? .4) : 0;
  const requestedTransom = transomVisible ? Math.max(.01, settings.shopTransomHeight ?? .4) : 0;
  const available = Math.max(0, height - .3 - topBand);
  const maxTransomHeight = Math.max(0, available - requestedSeparator);
  const boundedTransom = Math.min(requestedTransom, maxTransomHeight);
  const scale = Math.min(1, available / Math.max(.001, requestedSeparator + boundedTransom));
  const separatorBand = requestedSeparator * scale;
  const transomHeight = boundedTransom * scale;
  const transomFrame = Math.min(.05, width / 12, Math.max(.001, transomHeight / 5));
  return {
    topBand,
    separatorBand,
    transomHeight,
    transomFrame,
    maxArchRise: Math.max(0, transomHeight - transomFrame),
    maxTransomHeight,
  };
}
