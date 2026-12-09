import type maplibregl from 'maplibre-gl';

export type JageBabelMapStyleKey = 'satelit' | 'jalan2d' | 'medan3d';

export function buildJageBabelMapStyle(
  mode: JageBabelMapStyleKey = 'satelit'
): maplibregl.StyleSpecification {
  if (mode === 'jalan2d') {
    return {
      version: 8,
      sources: {
        esriStreet: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 18,
          attribution: 'Esri World Street Map',
        },
      },
      layers: [{ id: 'esri-street', type: 'raster', source: 'esriStreet' }],
    };
  }

  if (mode === 'medan3d') {
    return {
      version: 8,
      sources: {
        esriTopo: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 18,
          attribution: 'Esri World Topo Map',
        },
      },
      layers: [{ id: 'esri-topo', type: 'raster', source: 'esriTopo' }],
    };
  }

  // Default: Satelit Hybrid HD (sama persis dengan Aplikasi Mobile)
  return {
    version: 8,
    sources: {
      esriSat: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
        attribution: 'Esri World Imagery',
      },
      esriRoads: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
      },
      esriLabels: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
      },
    },
    layers: [
      { id: 'esri-sat', type: 'raster', source: 'esriSat' },
      { id: 'esri-roads', type: 'raster', source: 'esriRoads' },
      { id: 'esri-labels', type: 'raster', source: 'esriLabels' },
    ],
  };
}
