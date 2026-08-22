'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { listenOnce, sttSupported, ttsSupported, speak, stopSpeaking, type RecognizerHandle } from '@/lib/speech';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

type Phase = 'idle' | 'listening' | 'processing' | 'speaking' | 'error';

const INTENT_LABELS: Record<string, string> = {
  selling_recommendation: 'Market recommendation',
  regional_prices: 'Regional prices',
  order_status: 'Order status',
  general: 'General',
};

export default function VoicePage() {
  const { t, lang } = useI18n();
  const [phase, setPhase] = useState<Phase>('idle');
  const [partial, setPartial] = useState('');
  const [transcript, setTranscript] = useState('');
  const [editedTranscript, setEditedTranscript] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [response, setResponse] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [sttOk, setSttOk] = useState(true);
  const handleRef = useRef<RecognizerHandle | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { handleRef.current?.stop(); stopSpeaking(); if (timerRef.current) clearInterval(timerRef.current); }, []);

  function startListening() {
    setErrorMsg('');
    setResponse(null);
    setPartial('');
    setTranscript('');
    setEditedTranscript('');
    setElapsed(0);
    setPhase('listening');
    timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
    const h = listenOnce({
      lang,
      onPartial: setPartial,
      onFinal: (txt) => {
        setTranscript(txt);
        setEditedTranscript(txt);
      },
      onError: (code) => {
        if (timerRef.current) clearInterval(timerRef.current);
        setPhase('error');
        setErrorMsg(
          code === 'not-allowed' || code === 'service-not-allowed'
            ? 'Microphone permission denied. Allow mic access or type your question below.'
            : code === 'no-speech'
              ? 'No speech detected. Tap the mic and try again.'
              : `Speech recognition unavailable (${code}). Type your question below.`,
        );
      },
      onEnd: () => {
        if (timerRef.current) clearInterval(timerRef.current);
        // If we captured something, ask; otherwise stay idle.
        setTimeout(() => {
          setPartial('');
          setPhase((p) => (p === 'listening' ? 'idle' : p));
        }, 150);
      },
    });
    handleRef.current = h;
    if (!h) {
      setSttOk(false);
      setPhase('error');
      setErrorMsg('Speech recognition is not supported in this browser. Type your question below.');
    }
  }

  async function ask(text: string) {
    const q = text.trim();
    if (!q) {
      setPhase('error');
      setErrorMsg('Empty transcription — nothing to ask.');
      return;
    }
    stopSpeaking();
    setPhase('processing');
    try {
      const data = await api.voice(q, lang);
      setResponse({ ...data, question: q });
      const spoken: string = data.response_text ?? '';
      if (spoken && speak(spoken, lang)) setPhase('speaking');
      else setPhase('idle');
    } catch (e: any) {
      setPhase('error');
      setErrorMsg(e?.message || 'Could not reach KISANLINK. Is the backend running?');
    }
  }

  const rec = response?.recommendation ?? null;

  return (
    <DashboardLayout>
      <p className="label-micro">{t('voiceAssistant')}</p>
      <h1 className="display-hero text-3xl md:text-5xl text-charcoal-900 mt-1">{t('askKisanlink')}</h1>

      {/* Mic control */}
      <div className="panel-hero p-6 md:p-8 mt-5 flex flex-col items-center text-center relative overflow-hidden">
        <p className="text-rice-200/75 text-sm">{t('voiceHint')}</p>
        <button
          onClick={phase === 'listening' ? () => handleRef.current?.stop() : startListening}
          disabled={phase === 'processing'}
          aria-label={phase === 'listening' ? 'Stop recording' : 'Start speaking'}
          className={`mt-5 grid place-items-center w-28 h-28 md:w-32 md:h-32 rounded-full transition-transform focus-visible:ring-4 focus-visible:ring-gold-400 ${
            phase === 'listening'
              ? 'bg-red-500 scale-105 animate-pulse shadow-[0_0_60px_rgba(239,68,68,0.45)]'
              : 'bg-gold-400 hover:bg-gold-300 shadow-lift active:scale-95'
          }`}
        >
          <span className="text-4xl md:text-5xl" aria-hidden="true">{phase === 'listening' ? '⏹' : '🎙'}</span>
        </button>

        <p className="mt-4 text-lg font-semibold text-rice-50 min-h-7" aria-live="polite">
          {phase === 'idle' && (response?.question ? 'Tap to ask another question' : 'Tap to speak')}
          {phase === 'listening' && `${t('listening')} ${elapsed}s${partial ? ` · “${partial}”` : ''}`}
          {phase === 'processing' && t('thinking')}
          {phase === 'speaking' && '🔊 Kisanlink is speaking…'}
          {phase === 'error' && errorMsg}
        </p>

        {(phase === 'speaking' || phase === 'processing') && (
          <button
            className="btn-onhero mt-3"
            onClick={() => { stopSpeaking(); setPhase('idle'); }}
          >
            Stop
          </button>
        )}
      </div>

      {/* YOU SAID — editable before asking */}
      {transcript && (
        <div className="card mt-5">
          <p className="label-micro">You said</p>
          {!response ? (
            <>
              <textarea
                className="input mt-2 h-16"
                value={editedTranscript}
                onChange={(e) => setEditedTranscript(e.target.value)}
                aria-label="Edit transcription"
              />
              <div className="flex gap-2 mt-3">
                <button className="btn-primary text-sm" onClick={() => ask(editedTranscript)}>Ask</button>
                <button
                  className="btn-secondary text-sm"
                  onClick={() => { setTranscript(''); setEditedTranscript(''); setPhase('idle'); startListening(); }}
                >
                  Retry
                </button>
              </div>
            </>
          ) : (
            <p className="text-lg mt-1 text-charcoal-800">“{response.question}”</p>
          )}
        </div>
      )}

      {/* Typed fallback — always available */}
      <form
        className="card mt-5 flex gap-2 items-end"
        onSubmit={(e) => { e.preventDefault(); const el = (e.currentTarget.elements.namedItem('q') as HTMLInputElement); ask(el.value); el.value = ''; }}
      >
        <input name="q" className="input" placeholder={sttOk ? 'Or type your question…' : 'Type your question…'} aria-label="Type your question" />
        <button type="submit" className="btn-primary shrink-0">Ask</button>
      </form>

      {/* Structured response — real backend data */}
      {response && (
        <div className="card mt-5 animate-rise">
          <div className="flex items-center justify-between gap-3">
            <p className="label-micro">Your question</p>
            {response.intent && <span className="badge badge-gold">{INTENT_LABELS[response.intent] ?? response.intent}</span>}
          </div>
          <p className="text-lg mt-1 text-charcoal-800">“{response.question}”</p>

          <p className="mt-4 text-xl leading-relaxed text-charcoal-900 font-medium">{response.response_text}</p>

          {rec && (
            <div className="mt-5 pt-4 border-t border-charcoal-900/10 grid sm:grid-cols-3 gap-4">
              <div>
                <p className="label-micro">Recommended market</p>
                <p className="text-2xl font-black text-charcoal-900 mt-0.5">{rec.recommended_market_city}</p>
              </div>
              <div>
                <p className="label-micro">Expected net</p>
                <p className="text-2xl font-black num text-leaf-700 mt-0.5">₹{rec.expected_net_per_kg}/kg</p>
              </div>
              <div>
                <p className="label-micro">Channel</p>
                <p className="text-lg font-semibold capitalize mt-1">{rec.recommended_channel}{rec.recommended_buyer ? ` · ${rec.recommended_buyer}` : ''}</p>
              </div>
              <div className="sm:col-span-3">
                <p className="label-micro">{t('whyTitle')}</p>
                <p className="text-sm text-charcoal-600 mt-1 leading-relaxed">{rec.explanation}</p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 mt-5">
            {response.response_text && ttsSupported() && (
              <button className="btn-secondary text-sm" onClick={() => { if (speak(response.response_text, lang)) setPhase('speaking'); }}>
                🔊 Play response
              </button>
            )}
            {response.intent === 'selling_recommendation' && (
              <Link href="/dashboard/farmer/market-opportunities" className="btn-primary text-sm">
                View full recommendation →
              </Link>
            )}
          </div>
        </div>
      )}

      {!ttsSupported() && (
        <p className="text-xs text-charcoal-400 mt-4">
          Text-to-speech is not available in this browser — responses are shown as readable text.
        </p>
      )}
    </DashboardLayout>
  );
}
