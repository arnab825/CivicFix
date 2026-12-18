import math
from datetime import datetime, timezone


class GeographicSimilarityService:
    """Computes Haversine distances, SQL bounding boxes, and recency/status weights."""

    EARTH_RADIUS_KM = 6371.0

    @classmethod
    def haversine_km(cls, lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        p1, p2 = math.radians(lat1), math.radians(lat2)
        dp = math.radians(lat2 - lat1)
        dl = math.radians(lon2 - lon1)
        a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        return 2 * cls.EARTH_RADIUS_KM * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    @classmethod
    def bounding_box(
        cls, lat: float, lng: float, radius_km: float
    ) -> tuple[float, float, float, float]:
        """Return (min_lat, max_lat, min_lng, max_lng) for fast SQL pre-filtering."""
        lat_delta = math.degrees(radius_km / cls.EARTH_RADIUS_KM)
        cos_lat = max(0.1, math.cos(math.radians(lat)))
        lng_delta = math.degrees(radius_km / (cls.EARTH_RADIUS_KM * cos_lat))
        return (
            max(-90.0, lat - lat_delta),
            min(90.0, lat + lat_delta),
            max(-180.0, lng - lng_delta),
            min(180.0, lng + lng_delta),
        )

    @staticmethod
    def recency_weight(created_at: datetime | None, now: datetime | None = None) -> float:
        if created_at is None:
            return 0.0
        ref = now or datetime.now(timezone.utc)
        ts = created_at if created_at.tzinfo else created_at.replace(tzinfo=timezone.utc)
        age_days = max(0.0, (ref - ts).total_seconds() / 86400.0)
        if age_days <= 7:
            return 0.05
        if age_days <= 30:
            return 0.02
        return 0.0

    @staticmethod
    def status_weight(status_value: str) -> float:
        if status_value in {"submitted", "under_review", "verified", "assigned", "in_progress", "reopened"}:
            return 0.04
        if status_value in {"resolved", "closed"}:
            return -0.06
        return 0.0
