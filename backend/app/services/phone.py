"""Phone numbers in one format (E.164, e.g. +919876543210) for SMS, WhatsApp and calls."""

import re

_E164 = re.compile(r"^\+[1-9]\d{7,14}$")
_INDIAN_MOBILE = re.compile(r"^\+91[6-9]\d{9}$")
_ALLOWED = re.compile(r"^[0-9+\-\s().]*$")


def normalize_phone(raw: str, default_country: str = "91") -> str:
    """Return the number as +<country><number>. Empty stays empty.

    Numbers without a country code are taken as Indian: "98765 43210",
    "098765 43210" and "91 98765 43210" all become "+919876543210".
    Raises ValueError for anything that can't be a real phone number.
    """
    raw = (raw or "").strip()
    if not raw:
        return ""
    if not _ALLOWED.match(raw):
        raise ValueError("Phone number can only contain digits, spaces, + - ( )")
    digits = re.sub(r"\D", "", raw)
    if raw.startswith("+"):
        number = "+" + digits
    elif raw.startswith("00"):
        number = "+" + digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        number = f"+{default_country}{digits[1:]}"
    elif len(digits) == 12 and digits.startswith(default_country):
        number = "+" + digits
    elif len(digits) == 10:
        number = f"+{default_country}{digits}"
    else:
        raise ValueError("Enter the full phone number, e.g. +91 98765 43210")

    if not _E164.match(number):
        raise ValueError("Enter the full phone number, e.g. +91 98765 43210")
    if number.startswith("+91") and not _INDIAN_MOBILE.match(number):
        raise ValueError("Indian mobile numbers have 10 digits and start with 6, 7, 8 or 9")
    return number


def mask_phone(number: str) -> str:
    """For logs: +9198xxxxxx10."""
    if len(number) < 6:
        return "***"
    return number[:5] + "x" * (len(number) - 7) + number[-2:]
