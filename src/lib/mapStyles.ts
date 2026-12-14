import type maplibregl from 'maplibre-gl';

export type JageBabelMapStyleKey = 'satelit' | 'jalan2d';

export function buildJageBabelMapStyle(
  mode: JageBabelMapStyleKey = 'satelit'
): maplibregl.StyleSpecification {
  if (mode === 'jalan2d') {
    return {
      version: 8,
      sources: {
        roadTiles: {
          type: 'raster',
          tiles: [
            'https://mt0.google.com/vt/lyrs=m&hl=id&apistyle=s.t:2|p.v:off&x={x}&y={y}&z={z}',
            'https://mt1.google.com/vt/lyrs=m&hl=id&apistyle=s.t:2|p.v:off&x={x}&y={y}&z={z}',
            'https://mt2.google.com/vt/lyrs=m&hl=id&apistyle=s.t:2|p.v:off&x={x}&y={y}&z={z}',
            'https://mt3.google.com/vt/lyrs=m&hl=id&apistyle=s.t:2|p.v:off&x={x}&y={y}&z={z}',
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: 'Map data © Google',
        },
      },
      layers: [{ id: 'road-tiles', type: 'raster', source: 'roadTiles' }],
    };
  }

  // Default: Satelit Hybrid HD (1 layer pre-composited: 3x lebih ringan dari 3 layer Esri)
  return {
    version: 8,
    sources: {
      satHybridTiles: {
        type: 'raster',
        tiles: [
          'https://mt0.google.com/vt/lyrs=y&hl=id&apistyle=s.t:2|p.v:off&x={x}&y={y}&z={z}',
          'https://mt1.google.com/vt/lyrs=y&hl=id&apistyle=s.t:2|p.v:off&x={x}&y={y}&z={z}',
          'https://mt2.google.com/vt/lyrs=y&hl=id&apistyle=s.t:2|p.v:off&x={x}&y={y}&z={z}',
          'https://mt3.google.com/vt/lyrs=y&hl=id&apistyle=s.t:2|p.v:off&x={x}&y={y}&z={z}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Imagery © Google',
      },
    },
    layers: [{ id: 'sat-hybrid-tiles', type: 'raster', source: 'satHybridTiles' }],
  };
}
