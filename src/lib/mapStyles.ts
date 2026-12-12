import type maplibregl from 'maplibre-gl';

export type JageBabelMapStyleKey = 'satelit' | 'jalan2d' | 'medan3d';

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
            'https://mt0.google.com/vt/lyrs=m&hl=id&x={x}&y={y}&z={z}',
            'https://mt1.google.com/vt/lyrs=m&hl=id&x={x}&y={y}&z={z}',
            'https://mt2.google.com/vt/lyrs=m&hl=id&x={x}&y={y}&z={z}',
            'https://mt3.google.com/vt/lyrs=m&hl=id&x={x}&y={y}&z={z}',
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: 'Map data © Google',
        },
      },
      layers: [{ id: 'road-tiles', type: 'raster', source: 'roadTiles' }],
    };
  }

  if (mode === 'medan3d') {
    return {
      version: 8,
      sources: {
        terrainTiles: {
          type: 'raster',
          tiles: [
            'https://mt0.google.com/vt/lyrs=p&hl=id&x={x}&y={y}&z={z}',
            'https://mt1.google.com/vt/lyrs=p&hl=id&x={x}&y={y}&z={z}',
            'https://mt2.google.com/vt/lyrs=p&hl=id&x={x}&y={y}&z={z}',
            'https://mt3.google.com/vt/lyrs=p&hl=id&x={x}&y={y}&z={z}',
          ],
          tileSize: 256,
          maxzoom: 16,
          attribution: 'Terrain data © Google',
        },
        terrainDem: {
          type: 'raster-dem',
          tiles: [
            'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
          ],
          encoding: 'terrarium',
          tileSize: 256,
          maxzoom: 15,
        },
      },
      terrain: {
        source: 'terrainDem',
        exaggeration: 1.5,
      },
      layers: [{ id: 'terrain-tiles', type: 'raster', source: 'terrainTiles' }],
    };
  }

  // Default: Satelit Hybrid HD (sama persis dengan Aplikasi Mobile)
  // Batasi maxzoom agar MapLibre melakukan overzoom halus dan tidak memunculkan
  // tile placeholder "Map data not yet available" di area pedesaan/pesisir Babel.
  return {
    version: 8,
    sources: {
      esriSat: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 17,
        attribution: 'Esri World Imagery',
      },
      esriRoads: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 16,
      },
      esriLabels: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 16,
      },
    },
    layers: [
      { id: 'esri-sat', type: 'raster', source: 'esriSat' },
      { id: 'esri-roads', type: 'raster', source: 'esriRoads' },
      { id: 'esri-labels', type: 'raster', source: 'esriLabels' },
    ],
  };
}
