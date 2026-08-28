"""Canonical produce classification.

Every produce item in KISANLINK maps to a single canonical identifier
(produce_id). Matching, search and aggregation MUST use produce_id equality,
never fuzzy text matching, so "Tomato" never matches "Potato".

Extend PRODUCE_ALIASES when supporting a new crop. The canonical name is the
short, human-facing one; aliases are every variant a user might type.
"""

from __future__ import annotations

from dataclasses import dataclass


PRODUCE_ALIASES: dict[str, str] = {
    # key: lowercased alias -> canonical produce_id
    "tomato": "Tomato",
    "tomatoes": "Tomato",
    "red tomato": "Tomato",
    "red tomatoes": "Tomato",
    "tamatar": "Tomato",
    "potato": "Potato",
    "potatoes": "Potato",
    "aloo": "Potato",
    "onion": "Onion",
    "onions": "Onion",
    "pyaaz": "Onion",
    "pyaaz,big": "Onion",
    "chili": "Chili",
    "chillies": "Chili",
    "green chilli": "Chili",
    "green chillies": "Chili",
    "mirchi": "Chili",
    "brinjal": "Brinjal",
    "eggplant": "Brinjal",
    "baingan": "Brinjal",
    "cauliflower": "Cauliflower",
    "gobhi": "Cauliflower",
    "cabbage": "Cabbage",
    "patta gobhi": "Cabbage",
    "carrot": "Carrot",
    "gajar": "Carrot",
    "beans": "Beans",
    "green beans": "Beans",
    "french beans": "Beans",
    "lady finger": "Ladies Finger",
    "okra": "Ladies Finger",
    "bhindi": "Ladies Finger",
    "spinach": "Spinach",
    "palak": "Spinach",
    "capsicum": "Capsicum",
    "bell pepper": "Capsicum",
    "shimla mirch": "Capsicum",
    "cucumber": "Cucumber",
    "kheera": "Cucumber",
    "pumpkin": "Pumpkin",
    "kaddu": "Pumpkin",
    "watermelon": "Watermelon",
    "tarbuj": "Watermelon",
    "mango": "Mango",
    "aam": "Mango",
    "banana": "Banana",
    "kela": "Banana",
    "lemon": "Lemon",
    "nimbu": "Lemon",
    "apple": "Apple",
    "pomegranate": "Pomegranate",
    "anar": "Pomegranate",
    "grapes": "Grapes",
    "angoor": "Grapes",
    "peas": "Green Peas",
    "green peas": "Green Peas",
    "matar": "Green Peas",
    "ginger": "Ginger",
    "adrak": "Ginger",
    "garlic": "Garlic",
    "lasun": "Garlic",
    "turmeric": "Turmeric",
    "haldi": "Turmeric",
    "coriander": "Coriander",
    "dhaniya": "Coriander",
    "mint": "Mint",
    "pudina": "Mint",
    "maize": "Maize",
    "corn": "Maize",
    "makki": "Maize",
    "wheat": "Wheat",
    "gehun": "Wheat",
    "rice": "Rice",
    "paddy": "Rice",
    "chana": "Bengal Gram",
    "bengal gram": "Bengal Gram",
    "chickpea": "Bengal Gram",
}

# Canonical produce ids that are valid even with no alias entry.
VALID_PRODUCE_IDS: set[str] = set(map(str, PRODUCE_ALIASES.values()))


@dataclass(frozen=True)
class ProduceInfo:
    produce_id: str
    canonical_name: str


def normalize_produce(raw: str) -> str:
    """Return the canonical produce_id for any user/crop-style string.

    Falls back to a title-cased normalized token if no alias matches, so that
    a genuinely new crop is still represented deterministically rather than
    failing. Matching remains exact on the returned id.
    """
    if not raw:
        return ""
    key = " ".join(raw.strip().lower().split())
    if key in PRODUCE_ALIASES:
        return PRODUCE_ALIASES[key]
    # Try progressively removing trailing 's' / common suffixes.
    if key.endswith("s") and key[:-1] in PRODUCE_ALIASES:
        return PRODUCE_ALIASES[key[:-1]]
    # Deterministic fallback: canonical Title Case of the token.
    return " ".join(w[:1].upper() + w[1:] for w in key.split())


def produce_info(raw: str) -> ProduceInfo:
    pid = normalize_produce(raw)
    return ProduceInfo(produce_id=pid, canonical_name=pid)


def is_valid_produce(pid: str) -> bool:
    """Whether a canonical produce_id is a known/catalogued item."""
    return pid in VALID_PRODUCE_IDS
