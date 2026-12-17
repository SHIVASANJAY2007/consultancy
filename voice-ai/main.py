"""Offline-first local AI Voice Service for SMS (Faster-Whisper + Piper / Indic-TTS + Ollama)."""

from __future__ import annotations

from collections import OrderedDict
import io
import os
import shutil
import subprocess
import tempfile
import wave
from typing import Any, Dict, List, Optional, Tuple

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

from nlu import parse_command_with_optional_ollama

app = FastAPI(title="SMS Offline Voice AI Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_whisper_model = None
_indic_tts_engine = None
_tts_cache: "OrderedDict[Tuple[str, str], Tuple[bytes, str]]" = OrderedDict()
_TTS_CACHE_MAX = 200


def _get_cached_tts(key: Tuple[str, str]) -> Optional[Tuple[bytes, str]]:
    hit = _tts_cache.get(key)
    if hit is not None:
        _tts_cache.move_to_end(key)
    return hit


def _put_cached_tts(key: Tuple[str, str], audio_bytes: bytes, media_type: str) -> None:
    _tts_cache[key] = (audio_bytes, media_type)
    _tts_cache.move_to_end(key)
    while len(_tts_cache) > _TTS_CACHE_MAX:
        _tts_cache.popitem(last=False)


def _get_whisper_model():
    global _whisper_model
    if _whisper_model is not None:
        return _whisper_model
    try:
        from faster_whisper import WhisperModel  # type: ignore

        model_size = os.getenv("WHISPER_MODEL", "small")
        device = os.getenv("WHISPER_DEVICE", "cpu")
        compute_type = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
        _whisper_model = WhisperModel(model_size, device=device, compute_type=compute_type)
        return _whisper_model
    except Exception:
        return None


def _has_piper() -> bool:
    return bool(shutil.which("piper")) or bool(os.getenv("PIPER_BIN"))


def _has_edge_tts() -> bool:
    try:
        import edge_tts  # noqa: F401
        return True
    except Exception:
        return False


def _has_indic_tts() -> bool:
    if os.getenv("INDIC_TTS_CMD"):
        return True
    try:
        import TTS  # noqa: F401
        return True
    except Exception:
        return False


class NluRequest(BaseModel):
    text: str
    items: List[Dict[str, Any]] = []
    languageHint: str = "en"


class TtsRequest(BaseModel):
    text: str
    language: str = "en"


@app.get("/health")
def health():
    whisper_available = False
    try:
        import faster_whisper  # noqa: F401
        whisper_available = True
    except Exception:
        whisper_available = False

    return {
        "status": "ok",
        "service": "sms-voice-ai",
        "engines": {
            "faster_whisper": whisper_available,
            "piper": _has_piper(),
            "indic_tts": _has_indic_tts(),
            "edge_tts": _has_edge_tts(),
            "ollama_model": os.getenv("OLLAMA_MODEL") or None,
        },
    }


@app.post("/stt")
async def speech_to_text(
    audio: UploadFile = File(...),
    language: Optional[str] = Form(default=None),
):
    model = _get_whisper_model()
    if model is None:
        raise HTTPException(
            status_code=503,
            detail="faster-whisper is not installed or model is unavailable locally.",
        )

    suffix = os.path.splitext(audio.filename or "audio.webm")[1] or ".webm"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await audio.read())
        tmp_path = tmp.name

    try:
        lang_arg = language if language in ("en", "ta") else None
        segments, info = model.transcribe(tmp_path, language=lang_arg, beam_size=3, vad_filter=True)
        transcript = " ".join(seg.text.strip() for seg in segments).strip()
        return {
            "text": transcript,
            "detectedLanguage": getattr(info, "language", lang_arg or "en"),
        }
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass


@app.post("/nlu")
def understand_command(req: NluRequest):
    return parse_command_with_optional_ollama(
        req.text,
        items=req.items,
        language_hint=req.languageHint,
    )


def _synthesize_with_piper(text: str, model_path: str) -> bytes:
    piper_bin = os.getenv("PIPER_BIN") or shutil.which("piper")
    if not piper_bin or not model_path or not os.path.exists(model_path):
        raise RuntimeError("Piper binary or voice model file not configured.")

    with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as out_wav:
        out_path = out_wav.name

    try:
        subprocess.run(
            [piper_bin, "--model", model_path, "--output_file", out_path],
            input=text.encode("utf-8"),
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        with open(out_path, "rb") as f:
            return f.read()
    finally:
        try:
            os.remove(out_path)
        except OSError:
            pass


def _synthesize_with_indic_tts(text: str) -> bytes:
    global _indic_tts_engine
    custom_cmd = os.getenv("INDIC_TTS_CMD")
    if custom_cmd:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as out_wav:
            out_path = out_wav.name
        try:
            subprocess.run(
                [custom_cmd, "--text", text, "--out", out_path],
                check=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
            with open(out_path, "rb") as f:
                return f.read()
        finally:
            try:
                os.remove(out_path)
            except OSError:
                pass

    model_path = os.getenv("INDIC_TTS_TA_MODEL")
    config_path = os.getenv("INDIC_TTS_TA_CONFIG")
    if not (model_path and config_path and os.path.exists(model_path) and os.path.exists(config_path)):
        raise RuntimeError("AI4Bharat Indic-TTS Tamil model paths not configured.")

    from TTS.utils.synthesizer import Synthesizer  # type: ignore

    if _indic_tts_engine is None:
        _indic_tts_engine = Synthesizer(tts_checkpoint=model_path, tts_config_path=config_path)

    wav = _indic_tts_engine.tts(text)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(22050)
        import array

        pcm = array.array("h", [max(-32768, min(32767, int(s * 32767))) for s in wav])
        wf.writeframes(pcm.tobytes())
    return buf.getvalue()


async def _synthesize_with_edge_tts(text: str, language: str) -> bytes:
    import edge_tts  # type: ignore

    voice = (
        os.getenv("EDGE_TTS_TA_VOICE", "ta-IN-PallaviNeural")
        if language == "ta"
        else os.getenv("EDGE_TTS_EN_VOICE", "en-IN-NeerjaNeural")
    )
    communicate = edge_tts.Communicate(text, voice=voice, rate="-2%")
    chunks = bytearray()
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio":
            chunks.extend(chunk["data"])
    if not chunks:
        raise RuntimeError("No audio produced by edge-tts.")
    return bytes(chunks)


@app.post("/tts")
async def text_to_speech(req: TtsRequest):
    text = (req.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text is required.")

    lang = "ta" if (req.language or "en").lower() in ("ta", "tanglish") else "en"
    cache_key = (lang, text)
    cached = _get_cached_tts(cache_key)
    if cached is not None:
        return Response(content=cached[0], media_type=cached[1])

    try:
        if lang == "ta":
            try:
                audio_bytes = _synthesize_with_indic_tts(text)
                _put_cached_tts(cache_key, audio_bytes, "audio/wav")
                return Response(content=audio_bytes, media_type="audio/wav")
            except Exception:
                if _has_edge_tts():
                    mp3_bytes = await _synthesize_with_edge_tts(text, "ta")
                    _put_cached_tts(cache_key, mp3_bytes, "audio/mpeg")
                    return Response(content=mp3_bytes, media_type="audio/mpeg")
                raise
        else:
            try:
                piper_model = os.getenv("PIPER_EN_MODEL", "")
                audio_bytes = _synthesize_with_piper(text, piper_model)
                _put_cached_tts(cache_key, audio_bytes, "audio/wav")
                return Response(content=audio_bytes, media_type="audio/wav")
            except Exception:
                if _has_edge_tts():
                    mp3_bytes = await _synthesize_with_edge_tts(text, "en")
                    _put_cached_tts(cache_key, mp3_bytes, "audio/mpeg")
                    return Response(content=mp3_bytes, media_type="audio/mpeg")
                raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Local TTS engine unavailable ({exc}). Client will use browser speech synthesis.",
        )
