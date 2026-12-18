"""Text helpers shared by the matching and quality layers."""


def normalize_text(text: str) -> str:
    """Lowercase with Turkish dotted/dotless I handled correctly.

    Python's str.lower() turns "İ" into "i" plus a combining dot, which
    breaks substring and n-gram overlap with the plain "i" users type
    elsewhere.
    """
    return text.replace("İ", "i").replace("I", "ı").lower()
