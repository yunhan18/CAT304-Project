export const gps = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(new Error("GPS is unavailable in this browser."));
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          accuracy: p.coords.accuracy,
          timestamp: p.timestamp,
        }),
      (e) => reject(new Error(e.message || "Location permission is required.")),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  });
