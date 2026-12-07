"""What the passenger should learn next in the driver's language, and what they already know.

Built from the passenger's own ride history (same device, same driver language):

* **Needed**: lines the passenger had to have translated, as quick phrases or speech.
* **Known**: a needed line counts as learned once the passenger says it themselves in
  the driver's language, i.e. on the passenger's turn the app heard the driver's
  language. Only lines that match something they once needed count, so the driver
  speaking during the passenger's turn is not mistaken for learning.

The summary then shows what is still to learn: this ride's lines first, then the ones
needed most often, then everyday phrases (a different mix per ride) to fill up.
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from difflib import SequenceMatcher

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.data.phrasebook import PHRASE_LABELS, phrase
from app.db.models import Message, Ride
from app.schemas import LearnedPhrase
from app.services import text_analysis as ta

LEARN_MAX = 3
KNOWN_MAX = 5
# Longer lines are hard to learn by ear; they stay in the conversation view.
MAX_CHARS = 70
# Past rides looked at (newest first).
HISTORY_RIDES = 50
# How close a spoken line must be to a phrase to count as saying it.
MATCH_RATIO = 0.8

# Everyday phrases used to fill up the list, in a per-ride order.
EVERYDAY_KEYS = (
    "stop_here", "how_much", "go_slowly", "wait_5", "why_route", "too_much", "repeat", "thank_you",
)


@dataclass
class _Item:
    key: str
    passenger_text: str
    driver_text: str
    # Other driver-language ways of saying it (the phrasebook's short labels).
    variants: list[str] = field(default_factory=list)
    uses: int = 0
    in_this_ride: bool = False
    order: int = 0  # position in this ride

    def out(self) -> LearnedPhrase:
        return LearnedPhrase(key=self.key, passenger_text=self.passenger_text, driver_text=self.driver_text)


def _phrase_item(key: str, passenger_lang: str, driver_lang: str) -> _Item | None:
    p, d = phrase(key, passenger_lang), phrase(key, driver_lang)
    if not p or not d:
        return None
    label = PHRASE_LABELS.get(key, {}).get(driver_lang)
    return _Item(key=key, passenger_text=p, driver_text=d, variants=[label] if label else [])


def _matches(said: str, item: _Item) -> bool:
    said_n = ta.normalize_for_match(said)
    if not said_n:
        return False
    for target in (item.driver_text, *item.variants):
        t = ta.normalize_for_match(target)
        if not t:
            continue
        if t in said_n or SequenceMatcher(None, said_n, t).ratio() >= MATCH_RATIO:
            return True
    return False


def _history(db: Session, ride: Ride) -> list[Ride]:
    stmt = (
        select(Ride)
        .where(Ride.device_id == ride.device_id, Ride.driver_lang == ride.driver_lang, Ride.id != ride.id)
        .order_by(Ride.started_at.desc())
        .limit(HISTORY_RIDES)
    )
    return [ride, *db.scalars(stmt)]


def learning_for(db: Session, ride: Ride) -> tuple[list[LearnedPhrase], list[LearnedPhrase]]:
    """(phrases to learn next, phrases the passenger already says themselves)."""
    driver_lang, passenger_lang = ride.driver_lang, ride.passenger_lang
    needed: dict[str, _Item] = {}  # by normalized driver text
    by_key: dict[str, _Item] = {}
    practised: list[str] = []  # driver-language lines the passenger said, newest ride first

    for r in _history(db, ride):
        this_ride = r.id == ride.id
        for m in sorted(r.messages, key=lambda m: m.seq):
            if m.kind == "speech" and m.claimed_speaker == "passenger" and m.source_lang == driver_lang:
                practised.append(m.original_text)
                continue
            if m.speaker != "passenger":
                continue
            item: _Item | None = None
            if m.phrase_key:
                if m.phrase_key not in PHRASE_LABELS or m.phrase_key == "intro":
                    continue
                item = by_key.get(m.phrase_key) or _phrase_item(m.phrase_key, passenger_lang, driver_lang)
            else:
                text, tr = m.original_text.strip(), (m.translation or "").strip()
                if (
                    m.unclear
                    or not tr
                    or m.target_lang != driver_lang
                    or m.source_lang == driver_lang
                    or len(text) > MAX_CHARS
                    or len(tr) > MAX_CHARS
                ):
                    continue
                item = _Item(key=f"msg:{m.id}", passenger_text=text, driver_text=tr)
            if item is None:
                continue
            norm = ta.normalize_for_match(item.driver_text)
            item = needed.setdefault(norm, item)
            if item.key in PHRASE_LABELS:
                by_key[item.key] = item
            item.uses += 1
            if this_ride and not item.in_this_ride:
                item.in_this_ride = True
                item.order = sum(i.in_this_ride for i in needed.values())

    def known(item: _Item) -> bool:
        return any(_matches(said, item) for said in practised)

    learned_already = [i for i in needed.values() if known(i)]
    to_learn = [i for i in needed.values() if not known(i)]
    to_learn.sort(key=lambda i: (not i.in_this_ride, i.order if i.in_this_ride else -i.uses))

    # Fill up with everyday phrases not already needed or known.
    if len(to_learn) < LEARN_MAX:
        taken = {ta.normalize_for_match(i.driver_text) for i in needed.values()}
        fill = sorted(EVERYDAY_KEYS, key=lambda k: hashlib.sha1(f"{ride.id}:{k}".encode()).hexdigest())
        for k in fill:
            item = _phrase_item(k, passenger_lang, driver_lang)
            if item is None or ta.normalize_for_match(item.driver_text) in taken:
                continue
            if known(item):
                learned_already.append(item)
                continue
            to_learn.append(item)
            if len(to_learn) >= LEARN_MAX:
                break

    return [i.out() for i in to_learn[:LEARN_MAX]], [i.out() for i in learned_already[:KNOWN_MAX]]
