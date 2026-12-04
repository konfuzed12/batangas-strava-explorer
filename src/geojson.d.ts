declare module '*.geojson' {
  import type { Feature, FeatureCollection, GeoJsonObject } from 'geojson';

  const data: Feature | FeatureCollection | GeoJsonObject;
  export default data;
}
