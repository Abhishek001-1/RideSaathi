"""Mocked shared route for the navigation demo (Bengaluru: MG Road → Forum Mall).

In the full product this comes from the passenger's maps app via a share
intent. Each step has a manoeuvre key that maps to an offline phrase, so the
turn instruction can be spoken in the driver's language 100 m ahead.
"""

from typing import Final

MOCK_ROUTE: Final[dict] = {
    "id": "mg-road-to-forum-mall",
    "origin": "MG Road Metro Station",
    "destination": "Forum Mall, Koramangala",
    "total_distance_m": 6400,
    "steps": [
        {"maneuver": "go_straight", "road": "MG Road", "distance_m": 900},
        {"maneuver": "turn_right", "road": "Richmond Road", "distance_m": 1200},
        {"maneuver": "go_straight", "road": "Hosur Road", "distance_m": 2100},
        {"maneuver": "turn_left", "road": "Sony World Signal", "distance_m": 1300},
        {"maneuver": "turn_right", "road": "80 Feet Road", "distance_m": 700},
        {"maneuver": "u_turn", "road": "Forum Mall Gate", "distance_m": 200},
    ],
}

# Announce each turn this many metres before it.
ANNOUNCE_AHEAD_M: Final = 100
