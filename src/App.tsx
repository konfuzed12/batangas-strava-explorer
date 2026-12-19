
import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  useMap,
} from "react-leaflet";
import {
  booleanPointInPolygon,
  centroid,
} from "@turf/turf";
import type {
  Feature,
  FeatureCollection,
  Polygon,
  MultiPolygon,
  Geometry, 
} from "geojson";

import municipalitiesUrl from "./data/batangas-municipalities.geojson?url";
import provinceUrl from "./data/batangas-province.geojson?url";
import activitiesUrl from "./data/strava-activities-batangas-start-location.json?url";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import "./App.css";

type MunicipalityProperties = {
  shapeName?: string;
  [key: string]: unknown;
};

type MunicipalityFeature = Feature<
  Geometry,
  MunicipalityProperties
>;

type StravaActivity = {
  id: number;
  name: string;
  type: string;
  distance: number;
  moving_time: number;
  total_elevation_gain: number;
  start_date: string;
  location: string;
};

function MapZoom({
  selectedFeature,
}: {
  selectedFeature: Feature | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (selectedFeature) {
      const bounds = L.geoJSON(selectedFeature).getBounds();

      if (bounds.isValid()) {
        map.fitBounds(bounds, {
          padding: [40, 40],
          maxZoom: 13,
        });
      }
    }
  }, [selectedFeature, map]);

  return null;
}

function App() {
  const [municipalities, setMunicipalities] =
    useState<
      FeatureCollection<Geometry, MunicipalityProperties> | null
    >(null);

  const [province, setProvince] =
    useState<Feature<Polygon | MultiPolygon> | null>(null);

  const [activities, setActivities] =
    useState<StravaActivity[]>([]);

  const [selectedFeature, setSelectedFeature] =
    useState<Feature | null>(null);

  const [selectedMunicipality, setSelectedMunicipality] =
    useState("");

  const [activityFilter, setActivityFilter] =
    useState("All");

  const [activitySort, setActivitySort] =
    useState("newest");

  const [expandedActivity, setExpandedActivity] =
    useState<number | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState("");

  // Load project data.
  useEffect(() => {
    async function loadData() {
      try {
        const [
          municipalitiesResponse,
          provinceResponse,
          activitiesResponse,
        ] = await Promise.all([
          fetch(municipalitiesUrl),
          fetch(provinceUrl),
          fetch(activitiesUrl),
        ]);

        if (
          !municipalitiesResponse.ok ||
          !provinceResponse.ok ||
          !activitiesResponse.ok
        ) {
          throw new Error("Unable to load project data.");
        }

        const municipalityData =
          await municipalitiesResponse.json();

        const provinceData =
          await provinceResponse.json();

        const activityData =
          await activitiesResponse.json();

        if (!Array.isArray(activityData)) {
          throw new Error(
            "The Strava activity JSON format is invalid."
          );
        }

        const provinceFeatures =
          provinceData.type === "FeatureCollection"
            ? provinceData.features
            : [provinceData];

        const batangasProvince = provinceFeatures.find(
          (feature: any) =>
            feature.properties?.shapeName?.toLowerCase() ===
            "batangas"
        );

        if (!batangasProvince) {
          throw new Error("Batangas province was not found.");
        }

        setMunicipalities(municipalityData);
        setProvince(batangasProvince);
        setActivities(activityData);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unknown loading error."
        );
      }
    }

    loadData();
  }, []);

  if (error) {
    return <p>{error}</p>;
  }

  if (!municipalities || !province) {
    return <p>Loading Batangas Explorer...</p>;
  }

  // Identify municipalities inside Batangas province.
  const batangasMunicipalities = {
    ...municipalities,
    features: municipalities.features.filter(
      (municipality) => {
        if (!municipality.geometry) return false;

        const center = centroid(
          municipality as MunicipalityFeature
        );

        return booleanPointInPolygon(center, province);
      }
    ),
  };

  // Municipality search.
  const filteredMunicipalities =
    batangasMunicipalities.features.filter(
      (municipality) =>
        municipality.properties?.shapeName
          ?.toLowerCase()
          .includes(searchQuery.toLowerCase())
    );

  // Filter Strava activities.
  const filteredActivities = activities.filter(
    (activity) =>
      activity.location === selectedMunicipality &&
      (
        activityFilter === "All" ||
        activity.type === activityFilter
      )
  );

  // Sort activities.
  const sortedActivities = [...filteredActivities].sort(
    (a, b) => {
      switch (activitySort) {
        case "oldest":
          return (
            new Date(a.start_date).getTime() -
            new Date(b.start_date).getTime()
          );

        case "longest":
          return b.distance - a.distance;

        case "shortest":
          return a.distance - b.distance;

        default:
          return (
            new Date(b.start_date).getTime() -
            new Date(a.start_date).getTime()
          );
      }
    }
  );

  // Activity statistics.
  const totalDistance = filteredActivities.reduce(
    (total, activity) => total + activity.distance,
    0
  );

  const totalElevation = filteredActivities.reduce(
    (total, activity) =>
      total + activity.total_elevation_gain,
    0
  );

  const totalMovingTime = filteredActivities.reduce(
    (total, activity) =>
      total + activity.moving_time,
    0
  );

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    return hours > 0
      ? `${hours}h ${minutes}m`
      : `${minutes}m`;
  };

  const activityTypes = [
    "All",
    "Run",
    "Ride",
    "Walk",
    "Velomobile",
  ];

  return (
    <div className="app">
      <h1>Batangas Strava Explorer</h1>

      <p>
        Explore my Strava activities across Batangas.
      </p>

      <div className="explorer-layout">
        {/* MAP */}
        <div className="map-container">
          <MapContainer
            center={[13.95, 121.15]}
            zoom={10}
            scrollWheelZoom={true}
            className="map"
          >
            <MapZoom
              selectedFeature={selectedFeature}
            />

            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* ORANGE MUNICIPALITY MAP */}
            <GeoJSON
              data={batangasMunicipalities as any}
              style={(feature) => {
                const isSelected =
                  feature?.properties?.shapeName ===
                  selectedMunicipality;

                return {
                  color: isSelected
                    ? "#9a3412"
                    : "#ffffff",
                  weight: isSelected ? 3 : 1.5,
                  opacity: 1,
                  fillColor: isSelected
                    ? "#c2410c"
                    : "#f97316",
                  fillOpacity: isSelected ? 0.9 : 0.75,
                };
              }}
              onEachFeature={(feature, layer) => {
                const name =
                  feature.properties?.shapeName ??
                  "Unknown municipality";

                layer.bindTooltip(name, {
                  sticky: true,
                  direction: "auto",
                });

                // Cast to Leaflet Path to enable setStyle().
                const polygonLayer = layer as L.Path;

                // HOVER EFFECT.
                polygonLayer.on("mouseover", () => {
                  polygonLayer.setStyle({
                    fillColor: "#fb923c",
                    fillOpacity: 0.95,
                    weight: 2.5,
                  });
                });

                // RESTORE STYLE.
                polygonLayer.on("mouseout", () => {
                  const isSelected =
                    name === selectedMunicipality;

                  polygonLayer.setStyle({
                    color: isSelected
                      ? "#9a3412"
                      : "#ffffff",
                    weight: isSelected ? 3 : 1.5,
                    fillColor: isSelected
                      ? "#c2410c"
                      : "#f97316",
                    fillOpacity: isSelected ? 0.9 : 0.75,
                  });
                });

                // CLICK MUNICIPALITY.
                polygonLayer.on("click", () => {
                  setSelectedMunicipality(name);
                  setSelectedFeature(feature as Feature);
                  setExpandedActivity(null);
                });
              }}
            />
          </MapContainer>
        </div>

        {/* SELECTION PANEL */}
        <aside className="selection-panel">
          <h2>Explore Batangas</h2>

          <p>
            Explore all 34 cities and municipalities.
          </p>

          <p className="location-count">
            {batangasMunicipalities.features.length} locations available
          </p>

          {/* MUNICIPALITY SEARCH */}
          <input
            type="text"
            placeholder="Search municipality..."
            value={searchQuery}
            onChange={(e) =>
              setSearchQuery(e.target.value)
            }
            className="municipality-search"
          />

          <div className="search-results">
            {searchQuery &&
            filteredMunicipalities.length > 0 ? (
              filteredMunicipalities.map(
                (
                  municipality: MunicipalityFeature,
                  index: number
                ) => {
                  const name =
                    municipality.properties?.shapeName ??
                    "Unknown";

                  return (
                    <button
                      key={index}
                      className="search-result"
                      onClick={() => {
                        setSelectedMunicipality(name);
                        setSelectedFeature(
                          municipality as Feature
                        );
                        setSearchQuery("");
                        setExpandedActivity(null);
                      }}
                    >
                      {name}
                    </button>
                  );
                }
              )
            ) : searchQuery ? (
              <p>No municipality found.</p>
            ) : (
              <p>Start typing to find a place.</p>
            )}
          </div>

          <hr />

          {/* SELECTED MUNICIPALITY */}
          {selectedMunicipality ? (
            <>
              <h2>{selectedMunicipality}</h2>

              <p>
                {[
                  "Batangas City",
                  "Calaca",
                  "Lipa City",
                  "City of Tanauan",
                  "Santo Tomas",
                ].includes(selectedMunicipality)
                  ? "City"
                  : "Municipality"}{" "}
                • Batangas, Philippines
              </p>

              <h3>Strava Activities</h3>

              {/* ACTIVITY FILTERS */}
              <div className="activity-filters">
                {activityTypes.map((type) => (
                  <button
                    key={type}
                    className={
                      activityFilter === type
                        ? "filter-button active"
                        : "filter-button"
                    }
                    onClick={() => {
                      setActivityFilter(type);
                      setExpandedActivity(null);
                    }}
                  >
                    {type === "All"
                      ? "All Activities"
                      : type}
                  </button>
                ))}
              </div>

              {/* SORTING */}
              <div className="activity-sort">
                <label htmlFor="activity-sort">
                  Sort by:
                </label>

                <select
                  id="activity-sort"
                  value={activitySort}
                  onChange={(e) =>
                    setActivitySort(e.target.value)
                  }
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="longest">Longest Distance</option>
                  <option value="shortest">Shortest Distance</option>
                </select>
              </div>

              {/* ACTIVITY SUMMARY */}
              {filteredActivities.length > 0 && (
                <div className="activity-summary">
                  <div>
                    <strong>
                      {filteredActivities.length}
                    </strong>
                    <span>Activities</span>
                  </div>

                  <div>
                    <strong>
                      {(totalDistance / 1000).toFixed(2)} km
                    </strong>
                    <span>Total Distance</span>
                  </div>

                  <div>
                    <strong>
                      {totalElevation.toFixed(1)} m
                    </strong>
                    <span>Elevation Gain</span>
                  </div>

                  <div>
                    <strong>
                      {formatDuration(totalMovingTime)}
                    </strong>
                    <span>Moving Time</span>
                  </div>
                </div>
              )}

              {/* STRAVA ACTIVITY CARDS */}
              {sortedActivities.length > 0 ? (
                sortedActivities.map((activity) => (
                  <div
                    className="activity-card"
                    key={activity.id}
                    onClick={() =>
                      setExpandedActivity(
                        expandedActivity === activity.id
                          ? null
                          : activity.id
                      )
                    }
                  >
                    <h4>{activity.name}</h4>

                    <p>{activity.type}</p>

                    <p>
                      {new Date(
                        activity.start_date
                      ).toLocaleDateString("en-PH", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </p>

                    <p>
                      <strong>Distance:</strong>{" "}
                      {(activity.distance / 1000).toFixed(2)} km
                    </p>

                    <p>
                      <strong>Moving Time:</strong>{" "}
                      {formatDuration(activity.moving_time)}
                    </p>

                    <p>
                      <strong>Elevation Gain:</strong>{" "}
                      {activity.total_elevation_gain.toFixed(1)} m
                    </p>

                    {/* EXPANDED DETAILS */}
                    {expandedActivity === activity.id && (
                      <div className="activity-details">
                        <hr />

                        <p>
                          <strong>Activity ID:</strong>{" "}
                          {activity.id}
                        </p>

                        <p>
                          <strong>Activity Type:</strong>{" "}
                          {activity.type}
                        </p>

                        <p>
                          <strong>Full Date:</strong>{" "}
                          {new Date(
                            activity.start_date
                          ).toLocaleString("en-PH")}
                        </p>

                        <p>
                          <strong>Location:</strong>{" "}
                          {activity.location}
                        </p>

                        <p>
                          <strong>Average Speed:</strong>{" "}
                          {activity.moving_time > 0
                            ? (
                                (activity.distance /
                                  activity.moving_time) *
                                3.6
                              ).toFixed(2)
                            : "0.00"}{" "}
                          km/h
                        </p>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p>
                  No Strava activities found in this location.
                </p>
              )}
            </>
          ) : (
            <p>
              Select a municipality on the map or search above.
            </p>
          )}
        </aside>
      </div>

      {/* MUNICIPALITY LIST */}
      <div>
        <h3>
          Batangas Cities and Municipalities (34)
        </h3>

        <ul>
          {batangasMunicipalities.features.map(
            (
              municipality: MunicipalityFeature,
              index: number
            ) => (
              <li key={index}>
                {municipality.properties?.shapeName}
              </li>
            )
          )}
        </ul>
      </div>
    </div>
  );
}

export default App;
