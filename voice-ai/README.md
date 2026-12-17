# SMS Offline Voice AI Service (Python + FastAPI)

Local, open-source, offline-first voice recognition, NLU, and speech synthesis service for the **SMS Product Picking Assistant** in Sri Murugan Stores ERP.

## Stack
- **STT (Speech-to-Text)**: [Faster-Whisper](https://github.com/SYSTRAN/faster-whisper) (English, Tamil, Tanglish)
- **Tamil TTS**: [AI4Bharat Indic-TTS](https://github.com/AI4Bharat/Indic-TTS)
- **English TTS**: [Piper](https://github.com/rhasspy/piper)
- **NLU**: Deterministic Tamil/English/Tanglish rule parser + optional local [Ollama](https://ollama.com/) model
- **API**: FastAPI on `http://127.0.0.1:8001`

## Setup (Offline-First)

```bash
cd voice-ai
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

### Optional Local Models
1. **Faster-Whisper**: Automatically downloads once on first run (`WHISPER_MODEL=small`, `WHISPER_DEVICE=cpu`, `WHISPER_COMPUTE_TYPE=int8`), then runs 100% offline.
2. **Piper (English TTS)**:
   Set `PIPER_EN_MODEL=models/en_US-lessac-medium.onnx` (or `en_IN` voice model).
3. **AI4Bharat Indic-TTS (Tamil TTS)**:
   Set `INDIC_TTS_TA_MODEL` and `INDIC_TTS_TA_CONFIG` (or `INDIC_TTS_CMD`).
4. **Ollama (Optional LLM NLU fallback)**:
   Run `ollama serve` and set `OLLAMA_MODEL=qwen2.5:3b` (or `llama3.2`).

## Run Server

```bash
uvicorn main:app --host 127.0.0.1 --port 8001
```

If this local service is not running, the SMS Picking interface in the browser automatically falls back to offline deterministic Tamil/English/Tanglish NLU + Web Speech API and on-screen picking buttons.
