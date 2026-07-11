// ============================================================
// GEO UTILS — city coordinates + distance/drive-time estimates
//
// Coordinates cover every city in the US venues seed catalog.
// Drive times are estimated from great-circle distance with a
// road-winding factor — good enough for trip feasibility checks
// without an external routing API.
// ============================================================

// 'City|ST' -> [latitude, longitude]
export const CITY_COORDS = {
  'Allston|MA': [42.353, -71.132],
  'Alpharetta|GA': [34.075, -84.294],
  'Asbury Park|NJ': [40.220, -74.012],
  'Asheville|NC': [35.595, -82.551],
  'Atlanta|GA': [33.749, -84.388],
  'Austin|TX': [30.267, -97.743],
  'Bethel|NY': [41.655, -74.882],
  'Boston|MA': [42.360, -71.059],
  'Bristow|VA': [38.721, -77.545],
  'Brooklyn|NY': [40.678, -73.944],
  'Buffalo|NY': [42.887, -78.879],
  'Cambridge|MA': [42.373, -71.110],
  'Carrboro|NC': [35.910, -79.075],
  'Charlotte|NC': [35.227, -80.843],
  'Chicago|IL': [41.878, -87.630],
  'Cincinnati|OH': [39.103, -84.512],
  'Clarkston|MI': [42.735, -83.419],
  'Cleveland|OH': [41.499, -81.694],
  'Columbia|MD': [39.204, -76.861],
  'Columbus|OH': [39.961, -82.999],
  'Cuyahoga Falls|OH': [41.134, -81.485],
  'Dallas|TX': [32.777, -96.797],
  'Denver|CO': [39.739, -104.990],
  'Detroit|MI': [42.331, -83.046],
  'Dillon|CO': [39.630, -106.043],
  'East Troy|WI': [42.787, -88.405],
  'Elmont|NY': [40.701, -73.713],
  'Englewood|CO': [39.648, -104.988],
  'George|WA': [47.079, -119.858],
  'Greenwood Village|CO': [39.617, -104.951],
  'Highland Park|IL': [42.182, -87.800],
  'Hollywood|FL': [26.011, -80.149],
  'Holmdel|NJ': [40.345, -74.184],
  'Houston|TX': [29.760, -95.370],
  'Indianapolis|IN': [39.768, -86.158],
  'Inglewood|CA': [33.962, -118.353],
  'Jacksonville|FL': [30.332, -81.656],
  'Kansas City|MO': [39.100, -94.578],
  'Las Vegas|NV': [36.170, -115.140],
  'Los Angeles|CA': [34.052, -118.244],
  'Louisville|KY': [38.253, -85.758],
  'Memphis|TN': [35.150, -90.049],
  'Miami|FL': [25.762, -80.192],
  'Miami Beach|FL': [25.790, -80.130],
  'Millvale|PA': [40.481, -79.978],
  'Minneapolis|MN': [44.978, -93.265],
  'Mountain View|CA': [37.386, -122.084],
  'Nashville|TN': [36.163, -86.781],
  'New Orleans|LA': [29.951, -90.072],
  'New York|NY': [40.713, -74.006],
  'Newark|NJ': [40.736, -74.172],
  'Oakland|CA': [37.804, -122.271],
  'Orlando|FL': [28.538, -81.379],
  'Philadelphia|PA': [39.953, -75.165],
  'Phoenix|AZ': [33.448, -112.074],
  'Pittsburgh|PA': [40.441, -79.996],
  'Port Chester|NY': [41.002, -73.666],
  'Portland|OR': [45.515, -122.679],
  'Queens|NY': [40.728, -73.795],
  'Raleigh|NC': [35.780, -78.639],
  'Sacramento|CA': [38.582, -121.494],
  'Salt Lake City|UT': [40.761, -111.891],
  'San Antonio|TX': [29.425, -98.494],
  'San Diego|CA': [32.716, -117.161],
  'San Francisco|CA': [37.775, -122.419],
  'Santa Ana|CA': [33.746, -117.868],
  'Santa Barbara|CA': [34.421, -119.698],
  'Seattle|WA': [47.606, -122.332],
  'Silver Spring|MD': [38.990, -77.026],
  'Solana Beach|CA': [32.991, -117.271],
  'St. Louis|MO': [38.627, -90.199],
  'St. Paul|MN': [44.954, -93.090],
  'St. Petersburg|FL': [27.768, -82.640],
  'Tempe|AZ': [33.425, -111.940],
  'Toledo|OH': [41.654, -83.536],
  'Troutdale|OR': [45.539, -122.387],
  'Tucson|AZ': [32.222, -110.975],
  'Uncasville|CT': [41.435, -72.110],
  'Washington|DC': [38.907, -77.037],
  'West Hollywood|CA': [34.090, -118.362],
  'West Valley City|UT': [40.692, -111.994],
  'Westbury|NY': [40.756, -73.588],
};

const ROAD_WINDING_FACTOR = 1.25; // roads aren't straight lines
const AVG_DRIVE_MPH = 58;         // blended highway/city average

/**
 * Look up coordinates for a city. Matching is case-insensitive;
 * if state is omitted, the first city-name match wins.
 * Returns [lat, lng] or null.
 */
export function cityCoords(city, state) {
  if (!city) return null;
  const cityNorm = city.trim().toLowerCase();
  const stateNorm = (state || '').trim().toUpperCase();

  for (const [key, coords] of Object.entries(CITY_COORDS)) {
    const [kCity, kState] = key.split('|');
    if (kCity.toLowerCase() === cityNorm && (!stateNorm || kState === stateNorm)) {
      return coords;
    }
  }
  return null;
}

/** Great-circle distance in miles between [lat, lng] pairs. */
export function haversineMiles([lat1, lng1], [lat2, lng2]) {
  const R = 3958.8; // earth radius, miles
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Estimated road miles between two coordinate pairs. */
export function roadMiles(a, b) {
  return haversineMiles(a, b) * ROAD_WINDING_FACTOR;
}

/** Estimated drive hours between two coordinate pairs. */
export function driveHours(a, b) {
  return roadMiles(a, b) / AVG_DRIVE_MPH;
}

/** All known cities, for client autocomplete: [{ city, state }] */
export function knownCities() {
  return Object.keys(CITY_COORDS).map((key) => {
    const [city, state] = key.split('|');
    return { city, state };
  });
}
