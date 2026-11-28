"""Map a GPS position to the nearest city and its street language."""

from math import asin, cos, radians, sin, sqrt

from app.data.languages import CITIES, City

# Beyond this distance we don't guess; the passenger picks the language.
MAX_CITY_DISTANCE_KM = 150.0


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    dlat, dlng = radians(lat2 - lat1), radians(lng2 - lng1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlng / 2) ** 2
    return 2 * 6371.0 * asin(sqrt(a))


def nearest_city(lat: float, lng: float) -> tuple[City | None, float | None]:
    best = min(CITIES, key=lambda c: haversine_km(lat, lng, c.lat, c.lng))
    distance = haversine_km(lat, lng, best.lat, best.lng)
    if distance > MAX_CITY_DISTANCE_KM:
        return None, round(distance, 1)
    return best, round(distance, 1)
