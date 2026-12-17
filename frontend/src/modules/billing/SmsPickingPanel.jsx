import { useEffect, useState, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  AlertTriangle,
  MapPin,
  Send,
  History,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { buildSmsSpeechPlan } from '../../services/smsNlu';
import {
  checkLocalVoiceAiHealth,
  getAvailableVoicesSummary,
  understandCommandWithFallback,
  transcribeWithLocalWhisper,
  prefetchSpeechPlan,
  speakSpeechPlan,
  stopSpeaking,
  isBrowserSpeechRecognitionSupported,
  startBrowserSpeechRecognition,
} from '../../services/smsVoiceService';

const STATUS_BADGE = {
  PENDING: { tone: 'neutral', label: 'Pending' },
  PARTIALLY_COLLECTED: { tone: 'warning', label: 'Partial' },
  COLLECTED: { tone: 'success', label: 'Collected' },
  UNAVAILABLE: { tone: 'danger', label: 'Unavailable' },
};

export function SmsPickingPanel({ session: initialSession, onSessionUpdated, onOpenReceipt }) {
  const toast = useToast();
  const [session, setSession] = useState(initialSession);
  const [muted, setMuted] = useState(false);
  const [autoListen, setAutoListen] = useState(false);
  const [commandInput, setCommandInput] = useState('');
  const [interimText, setInterimText] = useState('');
  const [partialQty, setPartialQty] = useState('');
  const [showPartial, setShowPartial] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [lastSmsLine, setLastSmsLine] = useState('');
  const [aiHealth, setAiHealth] = useState({ online: false, engines: null });
  const [hasTamilBrowserVoice, setHasTamilBrowserVoice] = useState(true);
  const [voicesLoaded, setVoicesLoaded] = useState(false);

  const greetedSessionIdRef = useRef(null);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const speakingRef = useRef(false);
  const autoListenRef = useRef(false);
  const sessionRef = useRef(initialSession);
  const preferredLangRef = useRef(initialSession?.language || 'en');
  const languageSyncTimerRef = useRef(null);
  const handleCommandRef = useRef(null);

  useEffect(() => {
    autoListenRef.current = autoListen;
  }, [autoListen]);

  useEffect(() => {
    const isSameSession =
      initialSession?.id && sessionRef.current?.id && Number(initialSession.id) === Number(sessionRef.current.id);
    if (!isSameSession) {
      preferredLangRef.current = initialSession?.language || 'en';
    }
    const nextSession = isSameSession
      ? { ...initialSession, language: preferredLangRef.current || initialSession?.language || 'en' }
      : initialSession;
    setSession(nextSession);
    sessionRef.current = nextSession;
    const latestSms = [...(nextSession?.transcript || [])].reverse().find((t) => t.sender === 'SMS');
    if (latestSms?.text) setLastSmsLine(latestSms.text);
  }, [initialSession]);

  const stopMic = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
    setInterimText('');
  }, []);

  useEffect(() => {
    let retryTimer = null;
    checkLocalVoiceAiHealth(true).then((res) => {
      setAiHealth(res);
      if (!res.online) {
        retryTimer = setTimeout(() => {
          checkLocalVoiceAiHealth(true).then(setAiHealth);
        }, 2500);
      }
    });
    const updateVoices = () => {
      const summaryVoices = getAvailableVoicesSummary();
      setVoicesLoaded(summaryVoices.voicesLoaded);
      setHasTamilBrowserVoice(summaryVoices.hasTamilVoice);
    };
    updateVoices();
    const voiceTimer = setTimeout(updateVoices, 450);
    window.speechSynthesis?.addEventListener?.('voiceschanged', updateVoices);
    return () => {
      if (retryTimer) clearTimeout(retryTimer);
      clearTimeout(voiceTimer);
      if (languageSyncTimerRef.current) clearTimeout(languageSyncTimerRef.current);
      window.speechSynthesis?.removeEventListener?.('voiceschanged', updateVoices);
      stopMic();
      stopSpeaking();
    };
  }, [stopMic]);

  const items = session?.items || [];
  const currentIndex = Math.max(0, Math.min(items.length - 1, Number(session?.currentIndex || 0)));
  const currentItem = items[currentIndex] || null;
  const language = session?.language || 'en';
  const summary = session?.summary || {
    totalCount: items.length,
    collectedCount: 0,
    partialCount: 0,
    unavailableCount: 0,
    remainingCount: items.length,
    doneCount: 0,
    progressPct: 0,
  };

  const startMic = useCallback(async () => {
    if (speakingRef.current || listening) return;

    if (aiHealth.online && aiHealth.engines?.faster_whisper && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks = [];
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((tr) => tr.stop());
          setListening(false);
          const blob = new Blob(chunks, { type: 'audio/webm' });
          if (blob.size < 200) return;
          try {
            const res = await transcribeWithLocalWhisper(blob, sessionRef.current?.language || 'en');
            if (res?.text) await handleCommandRef.current?.(res.text);
          } catch (err) {
            toast.error(err.message || 'Voice transcription failed');
          }
        };
        setListening(true);
        recorder.start();
        return;
      } catch {
        setListening(false);
      }
    }

    if (isBrowserSpeechRecognitionSupported()) {
      setListening(true);
      setInterimText('');
      recognitionRef.current = startBrowserSpeechRecognition({
        language: sessionRef.current?.language || 'en',
        onInterim: (txt) => setInterimText(txt),
        onTranscript: (primary, alternatives) => {
          setInterimText('');
          handleCommandRef.current?.(primary, alternatives);
        },
        onError: (err) => {
          setInterimText('');
          setListening(false);
          toast.error(err?.message || 'Microphone error');
        },
        onEnd: () => {
          setListening(false);
          setInterimText('');
          recognitionRef.current = null;
        },
      });
      return;
    }

    toast.error('Microphone speech recognition unavailable in this browser. Type a command or start voice-ai.');
  }, [aiHealth, listening, toast]);

  const speakAndResume = useCallback(
    async (plan) => {
      if (!plan) return;
      if (plan.displayText) setLastSmsLine(plan.displayText);
      if (muted) return;

      const wasListening = listening || autoListenRef.current;
      if (listening) stopMic();
      speakingRef.current = true;
      try {
        await speakSpeechPlan(plan, { muted });
      } finally {
        speakingRef.current = false;
        if (
          wasListening &&
          autoListenRef.current &&
          sessionRef.current?.status === 'IN_PROGRESS'
        ) {
          setTimeout(() => {
            if (!speakingRef.current && autoListenRef.current) {
              startMic();
            }
          }, 250);
        }
      }
    },
    [listening, muted, startMic, stopMic]
  );

  // Initial voice greeting + first item prompt once per session
  useEffect(() => {
    if (!session?.id || greetedSessionIdRef.current === session.id) return;
    greetedSessionIdRef.current = session.id;
    if (session.status !== 'IN_PROGRESS' || !currentItem) return;

    const greetPlan = buildSmsSpeechPlan('GREETING', {}, language);
    const promptPlan = buildSmsSpeechPlan('PROMPT_ITEM', { item: currentItem, lead: 'first' }, language);
    const fullLine = `${greetPlan.displayText} ${promptPlan.displayText}`.trim();
    const combinedPlan = {
      language,
      displayText: fullLine,
      segments: [...(greetPlan.segments || []), ...(promptPlan.segments || [])],
      fallbackText: `${greetPlan.fallbackText || ''} ${promptPlan.fallbackText || ''}`.trim(),
      tanglishText: `${greetPlan.tanglishText || ''} ${promptPlan.tanglishText || ''}`.trim(),
    };

    speakAndResume(combinedPlan);

    if ((session.transcript || []).length === 0) {
      api
        .patch(`/picking/sessions/${session.id}`, {
          transcriptEntry: {
            sender: 'SMS',
            text: fullLine,
            language,
            timestamp: new Date().toISOString(),
          },
        })
        .then((res) => {
          const serverData = res.data.data;
          const activeLang = preferredLangRef.current || serverData.language;
          const activeIdx = sessionRef.current?.currentIndex;
          const merged = {
            ...serverData,
            language: activeLang,
            ...(Number.isInteger(activeIdx) ? { currentIndex: activeIdx } : {}),
          };
          setSession(merged);
          sessionRef.current = merged;
          onSessionUpdated?.(merged);
        })
        .catch(() => {});
    }
  }, [session?.id, session?.status, currentItem, language, speakAndResume, onSessionUpdated]);

  // Background prefetch switched-language audio for the active item when local neural AI is online
  useEffect(() => {
    if (!currentItem || !aiHealth.online) return;
    if (!(aiHealth.engines?.edge_tts || aiHealth.engines?.indic_tts || aiHealth.engines?.piper)) return;
    const langsToWarm = ['ta', 'tanglish', 'en'].filter((l) => l !== language);
    for (const targetLang of langsToWarm) {
      prefetchSpeechPlan(buildSmsSpeechPlan('PROMPT_ITEM', { item: currentItem, lead: 'first' }, targetLang));
    }
  }, [currentItem, aiHealth, language]);

  const findNextPendingIndex = (nextItems, fromIndex) => {
    for (let offset = 1; offset <= nextItems.length; offset += 1) {
      const idx = (fromIndex + offset) % nextItems.length;
      if (['PENDING', 'PARTIALLY_COLLECTED'].includes(nextItems[idx].status)) {
        return idx;
      }
    }
    return fromIndex;
  };

  const syncSessionState = (nextIdx, entries = [], nextLang = language) => {
    return api
      .patch(`/picking/sessions/${session.id}`, {
        currentIndex: nextIdx,
        language: nextLang,
        ...(entries.length > 0 ? { transcriptEntries: entries } : {}),
      })
      .then((res) => {
        const serverData = res.data.data;
        const activeLang = preferredLangRef.current || nextLang;
        const merged = { ...serverData, language: activeLang };
        setSession(merged);
        sessionRef.current = merged;
        onSessionUpdated?.(merged);
        return merged;
      });
  };

  const handleChangeLanguage = (nextLang) => {
    if (!session?.id || nextLang === language) return;
    // Update UI & preferred language immediately (0ms) so background syncs never snap back
    preferredLangRef.current = nextLang;
    setSession((prev) => {
      const updated = { ...prev, language: nextLang };
      sessionRef.current = updated;
      return updated;
    });

    let entry = null;
    if (currentItem) {
      const plan = buildSmsSpeechPlan('PROMPT_ITEM', { item: currentItem, lead: 'first' }, nextLang);
      entry = { sender: 'SMS', text: plan.displayText, language: nextLang, timestamp: new Date().toISOString() };
      speakAndResume(plan);
    }

    // Debounce backend persistence so rapid language switches never jam the sync queue
    if (languageSyncTimerRef.current) clearTimeout(languageSyncTimerRef.current);
    const targetIdx = currentIndex;
    languageSyncTimerRef.current = setTimeout(() => {
      if (preferredLangRef.current !== nextLang) return;
      syncSessionState(targetIdx, entry ? [entry] : [], nextLang).catch(() => {});
    }, 650);
  };

  const handleUpdateItemStatus = async (
    targetStatus,
    { qtyOverride = null, replyLang = language, employeeText = null } = {}
  ) => {
    if (!currentItem || busy) return;
    setBusy(true);
    try {
      preferredLangRef.current = replyLang;
      const simulatedItems = items.map((it, i) =>
        i === currentIndex
          ? {
              ...it,
              status: targetStatus,
              collectedQty:
                targetStatus === 'COLLECTED'
                  ? Number(it.requiredQty || 0)
                  : targetStatus === 'PARTIALLY_COLLECTED'
                  ? Number(qtyOverride ?? it.collectedQty ?? 0)
                  : 0,
            }
          : it
      );
      const simulatedCollected = simulatedItems.filter((it) => it.status === 'COLLECTED').length;
      const simulatedPartial = simulatedItems.filter((it) => it.status === 'PARTIALLY_COLLECTED').length;
      const simulatedUnavailable = simulatedItems.filter((it) => it.status === 'UNAVAILABLE').length;
      const simulatedRemaining = simulatedItems.filter((it) =>
        ['PENDING', 'PARTIALLY_COLLECTED'].includes(it.status)
      ).length;
      const allSimulatedDone = simulatedItems.length > 0 && simulatedRemaining === 0;
      const anySimulatedUnavailable = simulatedUnavailable > 0 || simulatedPartial > 0;
      const simulatedSummary = {
        totalCount: simulatedItems.length,
        collectedCount: simulatedCollected,
        partialCount: simulatedPartial,
        unavailableCount: simulatedUnavailable,
        remainingCount: simulatedRemaining,
      };

      const nextIdxAfterCurrent =
        items.length > 1
          ? findNextPendingIndex(simulatedItems, currentIndex)
          : currentIndex;

      let speechPlan;
      if (allSimulatedDone) {
        speechPlan = anySimulatedUnavailable
          ? buildSmsSpeechPlan('COMPLETED_WITH_ISSUES', simulatedSummary, replyLang)
          : buildSmsSpeechPlan('ALL_DONE', {}, replyLang);
      } else {
        const nextItem = items[nextIdxAfterCurrent];
        const lead = targetStatus === 'COLLECTED' ? 'great' : 'next';
        const nextPlan = buildSmsSpeechPlan('PROMPT_ITEM', { item: nextItem, lead }, replyLang);
        if (targetStatus === 'UNAVAILABLE' || targetStatus === 'PARTIALLY_COLLECTED') {
          const prefixPlan =
            targetStatus === 'UNAVAILABLE'
              ? buildSmsSpeechPlan('MARKED_UNAVAILABLE', { item: currentItem }, replyLang)
              : buildSmsSpeechPlan('PARTIAL_COLLECTED', { item: currentItem, collectedQty: qtyOverride }, replyLang);
          speechPlan = {
            language: replyLang,
            displayText: `${prefixPlan.displayText} ${nextPlan.displayText}`.trim(),
            segments: [...(prefixPlan.segments || []), ...(nextPlan.segments || [])],
            fallbackText: `${prefixPlan.fallbackText || ''} ${nextPlan.fallbackText || ''}`.trim(),
            tanglishText: `${prefixPlan.tanglishText || ''} ${nextPlan.tanglishText || ''}`.trim(),
          };
        } else {
          speechPlan = nextPlan;
        }
      }

      // Warm TTS audio in parallel while waiting for backend verification
      if (!muted) prefetchSpeechPlan(speechPlan);

      const entries = [
        ...(employeeText
          ? [{ sender: 'EMPLOYEE', text: employeeText, language: replyLang, timestamp: new Date().toISOString() }]
          : []),
        { sender: 'SMS', text: speechPlan.displayText, language: replyLang, timestamp: new Date().toISOString() },
      ];

      // Verify backend update before announcing success (Bill Agent.md §7) — single fast PATCH call
      const res = await api.patch(`/picking/sessions/${session.id}/items/${currentItem.productId}`, {
        status: targetStatus,
        ...(qtyOverride !== null ? { collectedQty: qtyOverride } : {}),
        currentIndex: nextIdxAfterCurrent,
        language: replyLang,
        transcriptEntries: entries,
      });

      const updated = { ...res.data.data, language: preferredLangRef.current || replyLang };
      setSession(updated);
      sessionRef.current = updated;
      onSessionUpdated?.(updated);
      setShowPartial(false);
      setPartialQty('');

      await speakAndResume(speechPlan);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update picking status'));
    } finally {
      setBusy(false);
    }
  };

  const handleMoveIndex = (nextIdx, lead = 'next', replyLang = language, empEntry = null) => {
    if (!items.length || busy) return;
    const bounded = Math.max(0, Math.min(items.length - 1, nextIdx));
    const targetItem = items[bounded];
    const plan = buildSmsSpeechPlan('PROMPT_ITEM', { item: targetItem, lead }, replyLang);

    // Optimistic immediate UI & voice response, persisted in one PATCH
    const optimisticEntries = [
      ...(empEntry ? [empEntry] : []),
      { sender: 'SMS', text: plan.displayText, language: replyLang, timestamp: new Date().toISOString() },
    ];
    setSession((prev) => ({
      ...prev,
      currentIndex: bounded,
      language: replyLang,
      transcript: [...(prev.transcript || []), ...optimisticEntries].slice(-80),
    }));
    speakAndResume(plan);
    syncSessionState(bounded, optimisticEntries, replyLang).catch((err) => {
      toast.error(getErrorMessage(err));
    });
  };

  const handleRepeatLocation = () => {
    if (!currentItem) return;
    const plan = buildSmsSpeechPlan('PROMPT_ITEM', { item: currentItem, lead: 'repeat' }, language);
    const entry = { sender: 'SMS', text: plan.displayText, language, timestamp: new Date().toISOString() };
    speakAndResume(plan);
    syncSessionState(currentIndex, [entry], language).catch(() => {});
  };

  const handleVoiceOrTextCommand = async (rawText, alternatives = []) => {
    const candidates = [rawText, ...(Array.isArray(alternatives) ? alternatives : [])]
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    if (!candidates.length || !session) return;

    setCommandInput('');
    let parsed = await understandCommandWithFallback(candidates[0], items, language);
    if (parsed.intent === 'UNKNOWN' && candidates.length > 1) {
      for (const alt of candidates.slice(1)) {
        const attempt = await understandCommandWithFallback(alt, items, language);
        if (attempt.intent !== 'UNKNOWN') {
          parsed = attempt;
          break;
        }
      }
    }

    const spokenText = candidates[0];
    const replyLang = parsed.language || preferredLangRef.current || language;
    preferredLangRef.current = replyLang;
    const empEntry = { sender: 'EMPLOYEE', text: spokenText, language: replyLang, timestamp: new Date().toISOString() };

    if (parsed.intent === 'COLLECTED') {
      await handleUpdateItemStatus('COLLECTED', { replyLang, employeeText: spokenText });
      return;
    }

    if (parsed.intent === 'PARTIAL_COLLECTED') {
      const qty = Number(parsed.quantity || 0);
      await handleUpdateItemStatus('PARTIALLY_COLLECTED', {
        qtyOverride: qty > 0 ? qty : 1,
        replyLang,
        employeeText: spokenText,
      });
      return;
    }

    if (parsed.intent === 'UNAVAILABLE') {
      await handleUpdateItemStatus('UNAVAILABLE', { replyLang, employeeText: spokenText });
      return;
    }

    if (parsed.intent === 'NEXT' || parsed.intent === 'SKIP') {
      handleMoveIndex((currentIndex + 1) % items.length, 'next', replyLang, empEntry);
      return;
    }

    if (parsed.intent === 'PREVIOUS') {
      handleMoveIndex((currentIndex - 1 + items.length) % items.length, 'next', replyLang, empEntry);
      return;
    }

    let plan;
    let nextIdx = currentIndex;

    if (parsed.intent === 'REPEAT') {
      plan = buildSmsSpeechPlan('PROMPT_ITEM', { item: currentItem, lead: 'repeat' }, replyLang);
    } else if (parsed.intent === 'REMAINING') {
      plan = buildSmsSpeechPlan('REMAINING', summary, replyLang);
    } else if (parsed.intent === 'FIND_PRODUCT') {
      const foundIdx = parsed.productId
        ? items.findIndex((it) => Number(it.productId) === Number(parsed.productId))
        : currentIndex;
      const found = foundIdx >= 0 ? items[foundIdx] : currentItem;
      if (foundIdx >= 0) nextIdx = foundIdx;
      plan = buildSmsSpeechPlan('FOUND_PRODUCT', { item: found }, replyLang);
    } else {
      plan = buildSmsSpeechPlan('UNKNOWN', {}, replyLang);
    }

    const smsEntry = { sender: 'SMS', text: plan.displayText, language: replyLang, timestamp: new Date().toISOString() };
    setSession((prev) => ({
      ...prev,
      currentIndex: nextIdx,
      language: replyLang,
      transcript: [...(prev.transcript || []), empEntry, smsEntry].slice(-80),
    }));
    speakAndResume(plan);
    syncSessionState(nextIdx, [empEntry, smsEntry], replyLang).catch(() => {});
  };

  handleCommandRef.current = handleVoiceOrTextCommand;

  if (!session) return null;

  return (
    <div className="space-y-3">
      {/* Compact Header & Progress */}
      <div className="erp-card p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-num text-sm font-bold">{session.invoiceNumber}</span>
            <Badge
              tone={
                session.status === 'COMPLETED'
                  ? 'success'
                  : session.status === 'COMPLETED_WITH_ISSUES'
                  ? 'warning'
                  : 'info'
              }
            >
              {summary.collectedCount}/{summary.totalCount} Collected
            </Badge>
            {summary.remainingCount > 0 && (
              <span className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                {summary.remainingCount} remaining
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-lg border overflow-hidden text-xs" style={{ borderColor: 'var(--color-border)' }}>
              {[
                { id: 'en', label: 'EN' },
                { id: 'ta', label: 'தமிழ்' },
                { id: 'tanglish', label: 'Tanglish' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChangeLanguage(opt.id)}
                  className="px-2.5 py-1 font-semibold cursor-pointer"
                  style={{
                    backgroundColor: language === opt.id ? 'var(--color-active-bg)' : 'var(--color-surface)',
                    color: language === opt.id ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if (!muted) stopSpeaking();
                setMuted((m) => !m);
              }}
              aria-label={muted ? 'Unmute voice' : 'Mute voice'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </Button>

            {onOpenReceipt && (
              <Button variant="secondary" size="sm" onClick={onOpenReceipt}>
                View Bill
              </Button>
            )}
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--color-surface-subtle)' }}>
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${summary.progressPct}%`,
              backgroundColor:
                session.status === 'COMPLETED_WITH_ISSUES' ? 'var(--color-warning)' : 'var(--color-success)',
            }}
          />
        </div>

        {language !== 'en' && !aiHealth.online && voicesLoaded && !hasTamilBrowserVoice && (
          <div className="text-[11px] px-2.5 py-1.5 rounded-md border" style={{ backgroundColor: 'var(--color-warning-soft)', borderColor: 'var(--color-warning)', color: 'var(--color-warning)' }}>
            Browser Tamil voice unavailable — speaking phonetic Tanglish fallback. Start the app with <code>npm run dev</code> (or use Microsoft Edge) for natural neural Tamil speech.
          </div>
        )}
      </div>

      {/* Main 2-Zone Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Focused Current Item + Integrated Voice Bar */}
        <div className="lg:col-span-7 erp-card p-4 sm:p-5 space-y-4">
          {currentItem && (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
                    Item {currentIndex + 1} of {items.length}
                  </span>
                  <h3 className="text-lg sm:text-xl font-bold leading-snug mt-0.5">
                    {language === 'ta' && currentItem.productNameTa ? currentItem.productNameTa : currentItem.productName}
                  </h3>
                </div>
                <Badge tone={STATUS_BADGE[currentItem.status]?.tone || 'neutral'}>
                  {STATUS_BADGE[currentItem.status]?.label || currentItem.status}
                </Badge>
              </div>

              {/* Quantity & Rack Position */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className="rounded-xl border p-3.5"
                  style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
                >
                  <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Collect Qty</div>
                  <div className="font-mono-num text-2xl font-bold mt-0.5">
                    {currentItem.requiredQty} {currentItem.unitCode}
                  </div>
                  {currentItem.status === 'PARTIALLY_COLLECTED' && (
                    <div className="text-xs mt-0.5 font-medium" style={{ color: 'var(--color-warning)' }}>
                      Picked: {currentItem.collectedQty} {currentItem.unitCode}
                    </div>
                  )}
                </div>

                <div
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: currentItem.position ? 'var(--color-accent-soft)' : 'var(--color-warning-soft)',
                    borderColor: currentItem.position ? 'var(--color-accent)' : 'var(--color-warning)',
                  }}
                >
                  <div className="text-xs flex items-center gap-1" style={{ color: 'var(--color-ink-muted)' }}>
                    <MapPin className="h-3.5 w-3.5" /> Rack Position
                  </div>
                  {currentItem.position ? (
                    <div className="text-2xl font-bold mt-0.5">{currentItem.position}</div>
                  ) : (
                    <div className="text-xs font-medium mt-1 flex items-start gap-1.5" style={{ color: 'var(--color-warning)' }}>
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>Not registered. Locate manually or update in Catalog.</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Primary + Secondary Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <Button loading={busy} onClick={() => handleUpdateItemStatus('COLLECTED')}>
                  <CheckCircle2 className="h-4 w-4" /> Mark as Collected
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy || items.length <= 1}
                  onClick={() => handleMoveIndex((currentIndex - 1 + items.length) % items.length, 'next')}
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy || items.length <= 1}
                  onClick={() => handleMoveIndex((currentIndex + 1) % items.length, 'next')}
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
                <Button variant="secondary" size="sm" disabled={busy} onClick={handleRepeatLocation}>
                  <RotateCcw className="h-3.5 w-3.5" /> Repeat
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setShowPartial((v) => !v);
                    setPartialQty(String(Math.max(1, Number(currentItem.requiredQty) - 1)));
                  }}
                >
                  Partial
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={busy}
                  onClick={() => handleUpdateItemStatus('UNAVAILABLE')}
                >
                  Unavailable
                </Button>
              </div>

              {showPartial && (
                <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg border text-xs" style={{ borderColor: 'var(--color-border)' }}>
                  <span>Collected qty (of {currentItem.requiredQty}):</span>
                  <input
                    type="number"
                    min="0.1"
                    max={currentItem.requiredQty}
                    step="0.5"
                    value={partialQty}
                    onChange={(e) => setPartialQty(e.target.value)}
                    className="w-20 rounded border px-2 py-1 font-mono-num"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  />
                  <Button
                    size="sm"
                    loading={busy}
                    onClick={() => handleUpdateItemStatus('PARTIALLY_COLLECTED', { qtyOverride: Number(partialQty) })}
                  >
                    Save
                  </Button>
                </div>
              )}
            </>
          )}

          {/* Integrated Single-Strip Voice & Command Bar */}
          <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--color-border)' }}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleVoiceOrTextCommand(commandInput);
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <Button
                type="button"
                variant={listening ? 'danger' : 'dark'}
                size="sm"
                onClick={() => (listening ? stopMic() : startMic())}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {listening ? 'Listening...' : 'Speak'}
              </Button>

              <input
                type="text"
                value={interimText || commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder='Say or type: "Collected", "எடுத்தாச்சு", "Eduthachu"...'
                className="flex-1 min-w-[180px] rounded-lg border px-3 py-1.5 text-xs"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />

              <Button type="submit" size="sm" variant="secondary" disabled={!commandInput.trim() || busy}>
                <Send className="h-3.5 w-3.5" />
              </Button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoListen}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setAutoListen(next);
                    if (next && !listening && !speakingRef.current) startMic();
                    if (!next && listening) stopMic();
                  }}
                />
                Hands-free auto-listen
              </label>

              {(session.transcript || []).length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHistory((h) => !h)}
                  className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <History className="h-3 w-3" />
                  {showHistory ? 'Hide log' : `Log (${session.transcript.length})`}
                </button>
              )}
            </div>

            {lastSmsLine && (
              <div
                className="rounded-lg px-3 py-2 text-xs"
                style={{ backgroundColor: 'var(--color-surface-subtle)', color: 'var(--color-ink)' }}
              >
                <strong style={{ color: 'var(--color-accent-text)' }}>SMS:</strong> {lastSmsLine}
              </div>
            )}

            {showHistory && (session.transcript || []).length > 0 && (
              <div
                className="max-h-36 overflow-y-auto rounded-lg border p-2.5 space-y-1 text-xs"
                style={{ borderColor: 'var(--color-border)' }}
              >
                {session.transcript.slice(-12).map((entry, idx) => (
                  <div key={idx}>
                    <strong>{entry.sender === 'SMS' ? 'SMS' : 'You'}:</strong> {entry.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Clean Invoice Picking Checklist */}
        <div className="lg:col-span-5 erp-card p-3.5 space-y-2">
          <div className="text-xs font-semibold px-1" style={{ color: 'var(--color-ink-muted)' }}>
            Invoice Items ({items.length})
          </div>
          <div className="divide-y max-h-[460px] overflow-y-auto" style={{ borderColor: 'var(--color-border)' }}>
            {items.map((item, idx) => {
              const active = idx === currentIndex;
              const badge = STATUS_BADGE[item.status] || STATUS_BADGE.PENDING;
              return (
                <button
                  key={item.productId}
                  type="button"
                  onClick={() => handleMoveIndex(idx, 'next')}
                  className="w-full py-2 px-2 text-left flex items-center justify-between gap-2 rounded-lg transition-colors cursor-pointer hover:bg-[var(--color-surface-hover)]"
                  style={{ backgroundColor: active ? 'var(--color-accent-soft)' : 'transparent' }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      {idx + 1}. {item.productName}
                    </div>
                    <div className="text-[11px] flex items-center gap-2" style={{ color: 'var(--color-ink-muted)' }}>
                      <span className="font-mono-num">
                        {item.collectedQty}/{item.requiredQty} {item.unitCode}
                      </span>
                      <span>·</span>
                      <span>{item.position || 'No Rack'}</span>
                    </div>
                  </div>
                  <Badge tone={badge.tone}>{badge.label}</Badge>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
