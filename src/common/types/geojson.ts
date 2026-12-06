/**
 * GeoJSON geometry as returned by PostGIS `ST_AsGeoJSON(...)::json`.
 */
export type GeoJsonGeometry = {
  type: string;
  coordinates: unknown;
};
