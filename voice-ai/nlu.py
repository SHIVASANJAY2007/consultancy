"""Offline Tamil, English, and Tanglish NLU + optional local Ollama fallback for SMS Picking."""

from __future__ import annotations

import json
import os
import re
from typing import Any, Dict, List, Optional
import urllib.request

TAMIL_RANGE_RE = re.compile(r"[\u0B80-\u0BFF]")

TANGLISH_MARKERS = {
    "eduthachu", "eduthaachu", "eduthachi", "eduthutten", "eduthuten", "eduthen",
    "yeduthachu", "yeduthaachu", "yeduthutten", "mudinjiduchu", "mudichachu", "mudinjichu",
    "pannitten", "paniten", "pannunga", "panunga", "pannu", "sollu", "sollunga", "solunga",
    "inga", "enga", "yenga", "irukku", "iruku", "irukka", "adutha", "aduthathu", "aduthu",
    "munnadi", "munnaadi", "pinnadi", "thirumba", "thirumbi", "tirumba", "marupadiyum",
    "innum", "ethana", "yethana", "eththana", "evlo", "evvalavu", "illa", "illai", "ille",
    "venum", "indha", "intha", "andha", "porul", "kidaikala", "kidaikkala", "kidaikkalai",
    "kedaikala", "kedaikkala", "mattum", "vidu", "vidunga", "meedhi", "baakki", "aachu",
}

SPOKEN_NUMBERS = {
    "one": 1.0, "onnu": 1.0, "ondru": 1.0, "ஒன்னு": 1.0, "ஒன்று": 1.0,
    "two": 2.0, "rendu": 2.0, "irandu": 2.0, "ரெண்டு": 2.0, "இரண்டு": 2.0,
    "three": 3.0, "moonu": 3.0, "moondru": 3.0, "மூணு": 3.0, "மூன்று": 3.0,
    "four": 4.0, "naalu": 4.0, "naangu": 4.0, "நாலு": 4.0, "நான்கு": 4.0,
    "five": 5.0, "anju": 5.0, "aindhu": 5.0, "அஞ்சு": 5.0, "ஐந்து": 5.0,
    "half": 0.5, "paadhi": 0.5, "பாதி": 0.5,
}


def _normalize(text: str) -> str:
    cleaned = re.sub(r"[^\w\s\u0B80-\u0BFF]", " ", (text or "").lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def _phonetic(word: str) -> str:
    w = re.sub(r"^y([aeiou])", r"\1", word)
    for pat, rep in (
        (r"aa+", "a"), (r"ee+", "i"), (r"oo+", "u"),
        (r"th", "t"), (r"dh", "d"), (r"kk+", "k"),
        (r"nn+", "n"), (r"ll+", "l"), (r"pp+", "p"),
    ):
        w = re.sub(pat, rep, w)
    return w


def _levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    dp = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        prev = i - 1
        dp[0] = i
        for j, cb in enumerate(b, 1):
            temp = dp[j]
            dp[j] = prev if ca == cb else 1 + min(prev, dp[j], dp[j - 1])
            prev = temp
    return dp[-1]


def _fuzzy_has(tokens: List[str], targets: List[str], max_dist: int = 2) -> bool:
    norm_targets = [_phonetic(t) for t in targets]
    for tok in tokens:
        if len(tok) < 4:
            continue
        nt = _phonetic(tok)
        for tgt in norm_targets:
            if nt == tgt:
                return True
            if abs(len(nt) - len(tgt)) <= max_dist and _levenshtein(nt, tgt) <= max_dist:
                return True
    return False


def detect_language(text: str, hint: str = "en") -> str:
    if TAMIL_RANGE_RE.search(text or ""):
        return "ta"
    tokens = _normalize(text).split()
    if any(t in TANGLISH_MARKERS for t in tokens):
        return "tanglish"
    if _fuzzy_has(
        tokens,
        ["eduthachu", "eduthutten", "mudinjiduchu", "pannunga", "sollunga", "thirumba", "kidaikala", "aduthathu"],
    ):
        return "tanglish"
    if hint in ("en", "ta", "tanglish"):
        return hint
    return "en"


def _extract_quantity(text: str) -> Optional[float]:
    m = re.search(r"(\d+(?:\.\d+)?)", text or "")
    if m:
        try:
            return float(m.group(1))
        except ValueError:
            pass
    for tok in _normalize(text).split():
        if tok in SPOKEN_NUMBERS:
            return SPOKEN_NUMBERS[tok]
    return None


def _match_product_query(text: str, items: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    lower = _normalize(text)
    best_item = None
    best_score = 0
    for item in items or []:
        name = _normalize(str(item.get("productName") or ""))
        name_ta = _normalize(str(item.get("productNameTa") or ""))
        words = [w for w in name.split() if len(w) >= 3 and not re.match(r"^\d+(kg|g|ml|l|pcs|pkt)$", w)]
        ta_words = [w for w in name_ta.split() if len(w) >= 2]
        score = 0
        if name and name in lower:
            score += 12
        if name_ta and name_ta in lower:
            score += 12
        for w in words:
            if w in lower:
                score += 2
        for w in ta_words:
            if w in lower:
                score += 2
        if score > best_score:
            best_score = score
            best_item = item
    return best_item if best_score > 0 else None


def parse_command_rules(
    text: str,
    items: Optional[List[Dict[str, Any]]] = None,
    language_hint: str = "en",
) -> Dict[str, Any]:
    raw = (text or "").strip()
    norm = _normalize(raw)
    tokens = norm.split()
    lang = detect_language(raw, language_hint)
    items = items or []

    if not raw:
        return {"intent": "UNKNOWN", "language": lang, "confidence": 0.0}

    if any(
        k in norm
        for k in (
            "where is", "wheres", "which rack", "location of", "rack location",
            "enga irukku", "enga iruku", "yenga irukku", "yenga iruku", "enga vechirukku",
            "எங்கே இருக்கு", "எங்க இருக்கு", "எங்கே உள்ளது", "எங்க உள்ளது", "எந்த ரேக்", "எங்கே", "எங்க",
        )
    ):
        matched = _match_product_query(raw, items)
        return {
            "intent": "FIND_PRODUCT",
            "language": lang,
            "productId": matched.get("productId") if matched else None,
            "productQuery": raw,
            "confidence": 0.94,
        }

    if any(
        k in norm
        for k in (
            "how many", "remaining", "pending", "left",
            "ethana", "yethana", "eththana", "innum ethana", "evlo", "evvalavu", "meedhi", "baakki",
            "எத்தனை", "மீதி", "பாக்கி", "எவ்வளவு",
        )
    ):
        return {"intent": "REMAINING", "language": lang, "confidence": 0.93}

    if (
        any(
            k in norm
            for k in (
                "unavailable", "not available", "out of stock", "no stock", "missing", "not found",
                "illa", "illai", "ille", "kidaikala", "kidaikkala", "kidaikkalai", "kedaikala", "kedaikkala",
                "இல்லை", "கிடைக்கவில்லை", "கிடைக்கல", "காணோம்",
            )
        )
        or _fuzzy_has(tokens, ["kidaikala", "kidaikkalai", "unavailable"])
    ):
        return {"intent": "UNAVAILABLE", "language": lang, "confidence": 0.92}

    qty = _extract_quantity(raw)
    if qty is not None and any(
        k in norm for k in ("partial", "partially", "only", "mattum", "மட்டும்", "பாதி", "half")
    ):
        return {"intent": "PARTIAL_COLLECTED", "language": lang, "quantity": qty, "confidence": 0.9}

    if (
        any(
            k in norm
            for k in (
                "collected", "collect", "picked", "got it", "done", "taken", "finish", "ok next",
                "eduthachu", "eduthaachu", "eduthachi", "yeduthachu", "eduthutten", "eduthuten", "eduthen",
                "eduthu aachu", "eduthuachu", "mudinjiduchu", "mudichachu", "mudinjichu", "pannitten", "paniten",
                "எடுத்தாச்சு", "எடுத்துட்டேன்", "எடுத்துவிட்டேன்", "எடுத்து ஆச்சு", "எடுத்தேன்", "எடுத்துட்டன்",
                "முடிஞ்சது", "முடிஞ்சுடுச்சு", "முடிந்தது", "ஆச்சு", "ஆயிடுச்சு",
            )
        )
        or _fuzzy_has(tokens, ["eduthachu", "eduthutten", "mudinjiduchu", "collected"])
    ):
        return {"intent": "COLLECTED", "language": lang, "confidence": 0.95}

    if (
        any(
            k in norm
            for k in (
                "previous", "prev", "go back", "back", "munnadi", "munnaadi", "pinnadi",
                "முந்தைய", "பின்னால்", "பின்னாடி", "முன்னாடி",
            )
        )
        or _fuzzy_has(tokens, ["previous", "munnadi"])
    ):
        return {"intent": "PREVIOUS", "language": lang, "confidence": 0.92}

    if (
        any(
            k in norm
            for k in (
                "repeat", "say again", "again", "pardon",
                "thirumba", "thirumbi", "tirumba", "marupadiyum", "sollunga", "solunga", "repeat pannunga", "repeat panunga",
                "மீண்டும்", "மறுபடியும்", "திருப்பி", "சொல்லுங்கள்", "சொல்லுங்க",
            )
        )
        or _fuzzy_has(tokens, ["thirumba", "marupadiyum", "sollunga", "repeat"])
    ):
        return {"intent": "REPEAT", "language": lang, "confidence": 0.92}

    if any(k in norm for k in ("skip", "pass", "vidu", "vidunga", "தவிர்", "விடு", "ஸ்கிப்")):
        return {"intent": "SKIP", "language": lang, "confidence": 0.9}

    if (
        any(k in norm for k in ("next", "adutha", "aduthathu", "aduthu", "அடுத்த", "அடுத்து"))
        or _fuzzy_has(tokens, ["adutha", "aduthathu"])
    ):
        return {"intent": "NEXT", "language": lang, "confidence": 0.92}

    direct_match = _match_product_query(raw, items)
    if direct_match:
        return {
            "intent": "FIND_PRODUCT",
            "language": lang,
            "productId": direct_match.get("productId"),
            "productQuery": raw,
            "confidence": 0.85,
        }

    return {"intent": "UNKNOWN", "language": lang, "confidence": 0.2}


def parse_command_with_optional_ollama(
    text: str,
    items: Optional[List[Dict[str, Any]]] = None,
    language_hint: str = "en",
) -> Dict[str, Any]:
    rule_res = parse_command_rules(text, items=items, language_hint=language_hint)
    if rule_res["intent"] != "UNKNOWN":
        rule_res["engine"] = "rules"
        return rule_res

    ollama_url = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
    ollama_model = os.getenv("OLLAMA_MODEL", "")
    if not ollama_model:
        rule_res["engine"] = "rules"
        return rule_res

    prompt = (
        "Classify this grocery store warehouse picking command into JSON with keys "
        '{"intent": one of ["COLLECTED","PARTIAL_COLLECTED","NEXT","PREVIOUS","REPEAT","FIND_PRODUCT","REMAINING","UNAVAILABLE","SKIP","UNKNOWN"], '
        '"language": one of ["en","ta","tanglish"], "quantity": number or null}.\n'
        f"Command: {text}\nReturn ONLY valid JSON."
    )
    payload = json.dumps({"model": ollama_model, "prompt": prompt, "stream": False}).encode("utf-8")
    req = urllib.request.Request(
        f"{ollama_url}/api/generate",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=4.0) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            raw_json = str(data.get("response") or "").strip()
            m = re.search(r"\{.*\}", raw_json, re.DOTALL)
            if m:
                parsed = json.loads(m.group(0))
                intent = parsed.get("intent", "UNKNOWN")
                if intent in {
                    "COLLECTED", "PARTIAL_COLLECTED", "NEXT", "PREVIOUS", "REPEAT",
                    "FIND_PRODUCT", "REMAINING", "UNAVAILABLE", "SKIP", "UNKNOWN",
                }:
                    return {
                        "intent": intent,
                        "language": parsed.get("language") or rule_res["language"],
                        "quantity": parsed.get("quantity"),
                        "confidence": 0.8,
                        "engine": f"ollama:{ollama_model}",
                    }
    except Exception:
        pass

    rule_res["engine"] = "rules"
    return rule_res
