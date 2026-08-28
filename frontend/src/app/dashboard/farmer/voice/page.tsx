'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { listenOnce, speak, stopSpeaking, ttsSupported, type RecognizerHandle } from '@/lib/speech';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

type Phase = 'idle' | 'listening' | 'processing' | 'speaking' | 'error';

const SUGGESTIONS = [
  { label: 'Where should I sell my tomatoes?', crop: 'Tomato' },
  { label: 'What is the tomato price across markets?', crop: 'Tomato' },
  { label: 'What is the weather risk in my area?', crop: 'Weather' },
  { label: 'Are there any B2B buyers for my harvest?', crop: 'Buyers' },
  { label: 'What is my current order status?', crop: 'Orders' },
];

export default function VoicePage() {
  const { t, lang } = useI18n();
  const INTENT_LABELS: Record<string, string> = {
    selling_recommendation: t('intentMarketRec') || 'Selling Recommendation',
    regional_prices: t('intentPrices') || 'Market Prices',
    weather_risk: t('weatherRisk') || 'Weather Risk',
    b2b_opportunities: t('b2bOpportunities') || 'B2B Buyers',
    order_status: t('intentOrderStatus') || 'Order Status',
    general: t('intentGeneral') || 'General Assistant',
  };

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
        // Automatically submit transcription for fast response
        if (txt.trim()) {
          ask(txt);
        }
      },
      onError: (code) => {
        if (timerRef.current) clearInterval(timerRef.current);
        setPhase('error');
        setErrorMsg(
          code === 'not-allowed' || code === 'service-not-allowed'
            ? t('micDenied') || 'Microphone access denied.'
            : code === 'no-speech'
              ? t('noSpeech') || 'No speech detected.'
              : t('recUnavailable') || 'Voice recognition unavailable.',
        );
      },
      onEnd: () => {
        if (timerRef.current) clearInterval(timerRef.current);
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
      setErrorMsg(t('recNotSupported') || 'Speech recognition not supported in this browser.');
    }
  }

  async function ask(text: string) {
    const q = text.trim();
    if (!q) {
      setPhase('error');
      setErrorMsg(t('emptyTranscription') || 'Please enter or speak a question.');
      return;
    }
    stopSpeaking();
    setPhase('processing');
    setErrorMsg('');
    try {
      const data = await api.voice(q, lang);
      setResponse({ ...data, question: q });
      const spoken: string = data.response_text ?? '';
      if (spoken && speak(spoken, lang)) setPhase('speaking');
      else setPhase('idle');
    } catch (e: any) {
      setPhase('error');
      setErrorMsg(e?.message || t('backendDown3') || 'Failed to connect to voice assistant.');
    }
  }

  const rec = response?.recommendation ?? null;
  const prices = response?.prices_data ?? null;
  const weather = response?.weather_data ?? null;
  const buyers = response?.buyers_data ?? null;
  const orders = response?.orders_data ?? null;

  return (
    <DashboardLayout>
      <div className="pb-4 border-b border-charcoal-900/10">
        <span className="text-xs font-bold uppercase tracking-wider text-forest-700">🎙 Multilingual Voice Assistant</span>
        <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-charcoal-900 mt-0.5">
          {t('askFarmFlow') || 'Ask FARM FLOW'}
        </h1>
        <p className="text-xs sm:text-sm text-charcoal-500 mt-0.5">
          Speak in English, हिन्दी, ಕನ್ನಡ, or తెలుగు. Instant real-time answers for prices, selling advice, and weather.
        </p>
      </div>

      {/* Hero Mic Control Panel */}
      <div className="rounded-2xl border border-gold-400/30 bg-gradient-to-br from-forest-950 via-forest-900 to-[#0e3022] p-6 sm:p-8 mt-5 flex flex-col items-center text-center relative overflow-hidden shadow-hero">
        <p className="text-rice-200/80 text-xs sm:text-sm font-medium">
          {t('voiceHint') || 'Tap the microphone and ask your question naturally'}
        </p>

        <button
          onClick={phase === 'listening' ? () => handleRef.current?.stop() : startListening}
          disabled={phase === 'processing'}
          aria-label={phase === 'listening' ? t('stopRecording') : t('startSpeaking')}
          className={`mt-6 grid place-items-center w-28 h-28 sm:w-32 sm:h-32 rounded-full transition-all transform focus-visible:ring-4 focus-visible:ring-gold-400 ${
            phase === 'listening'
              ? 'bg-red-500 scale-110 animate-pulse shadow-[0_0_60px_rgba(239,68,68,0.55)] text-white'
              : 'bg-gradient-to-br from-gold-400 to-amber-500 hover:from-gold-300 hover:to-amber-400 text-forest-950 shadow-xl active:scale-95'
          }`}
        >
          <span className="text-4xl sm:text-5xl" aria-hidden="true">
            {phase === 'listening' ? '⏹' : '🎙'}
          </span>
        </button>

        <p className="mt-4 text-base sm:text-lg font-bold text-rice-50 min-h-7" aria-live="polite">
          {phase === 'idle' && (response?.question ? 'Tap again to ask another question' : (t('tapToSpeak') || 'Tap the microphone to speak'))}
          {phase === 'listening' && `${t('listening') || 'Listening...'} ${elapsed}s${partial ? ` · “${partial}”` : ''}`}
          {phase === 'processing' && (t('thinking') || 'Analyzing market data and thinking...')}
          {phase === 'speaking' && (t('speaking') || 'Speaking answer...')}
          {phase === 'error' && errorMsg}
        </p>

        {(phase === 'speaking' || phase === 'processing') && (
          <button
            className="mt-3 px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition"
            onClick={() => { stopSpeaking(); setPhase('idle'); }}
          >
            ⏹ {t('stop') || 'Stop Audio'}
          </button>
        )}
      </div>

      {/* Clickable Suggestion Pills */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-charcoal-400 uppercase tracking-wider">Quick Prompts:</span>
        {SUGGESTIONS.map((s) => (
          <button
            key={s.label}
            onClick={() => ask(s.label)}
            className="text-xs font-medium px-3 py-1.5 rounded-full bg-white border border-charcoal-900/10 hover:border-forest-500 hover:bg-forest-50 text-charcoal-800 transition active:scale-95 shadow-sm"
          >
            💬 {s.label}
          </button>
        ))}
      </div>

      {/* Typed Input Fallback */}
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const el = (e.currentTarget.elements.namedItem('q') as HTMLInputElement);
          ask(el.value);
          el.value = '';
        }}
      >
        <input
          name="q"
          className="input !py-3 !text-sm"
          placeholder={sttOk ? (t('typeQuestion') || 'Type a question in English, Hindi, Kannada, or Telugu...') : 'Type your question here...'}
          aria-label="Type your question"
        />
        <button type="submit" className="btn-primary shrink-0 !py-3 !px-6 text-sm shadow-md">
          {t('ask') || 'Ask AI'}
        </button>
      </form>

      {/* Structured Direct Answer Card */}
      {response && (
        <div className="rounded-2xl border border-charcoal-900/10 bg-white p-6 mt-6 shadow-panel animate-rise space-y-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-charcoal-900/10">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-charcoal-400">{t('yourQuestion')}</p>
              <p className="text-base sm:text-lg font-bold text-charcoal-900 mt-0.5">“{response.question}”</p>
            </div>
            {response.intent && (
              <span className="badge badge-gold font-bold text-xs uppercase tracking-wider">
                {INTENT_LABELS[response.intent] ?? response.intent}
              </span>
            )}
          </div>

          {/* Spoken / Text Response */}
          <div className="p-4 rounded-xl bg-[#fcfaf5] border border-charcoal-900/10">
            <p className="text-lg sm:text-xl font-bold leading-relaxed text-charcoal-900">
              {response.response_text}
            </p>
          </div>

          {/* 1. REGIONAL PRICES DIRECT ANSWER CARD */}
          {prices && prices.length > 0 && (
            <div className="rounded-xl border border-charcoal-900/10 p-4 bg-white">
              <h3 className="font-black text-charcoal-900 text-sm mb-3 flex items-center gap-2">
                <span>📍</span> Current Market Price Comparison
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {prices.map((p: any, i: number) => (
                  <div
                    key={p.city}
                    className={`p-3 rounded-xl border text-center ${
                      i === 0 ? 'bg-leaf-50 border-leaf-400/60 ring-2 ring-leaf-400/20' : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span className="font-bold text-sm text-charcoal-900">{p.city}</span>
                      {i === 0 && <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-leaf-600 text-white">#1</span>}
                    </div>
                    <p className={`text-xl font-black num mt-1 ${i === 0 ? 'text-leaf-700' : 'text-charcoal-900'}`}>
                      ₹{p.price_per_kg.toFixed(2)}<span className="text-xs font-normal text-charcoal-500">/kg</span>
                    </p>
                    <p className="text-[10px] text-charcoal-400 mt-0.5">
                      {p.arrivals_tons ? `${p.arrivals_tons} tons arrival` : 'Modal price'}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex justify-end">
                <Link href="/dashboard/farmer/market-opportunities" className="text-xs font-bold text-forest-700 hover:underline">
                  Compare Net Returns in Market Opportunities →
                </Link>
              </div>
            </div>
          )}

          {/* 2. SELLING RECOMMENDATION DIRECT CARD */}
          {rec && (
            <div className="rounded-xl border border-forest-800 bg-forest-950 text-white p-5 shadow-hero">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-gold-300">#1 Recommended Market</span>
                  <h3 className="text-2xl sm:text-3xl font-black text-white mt-0.5">{rec.recommended_market_city}</h3>
                </div>
                <div className="text-right">
                  <span className="text-xs text-rice-200/70">Expected Net Realization</span>
                  <p className="text-2xl sm:text-3xl font-black num text-gold-300">₹{rec.expected_net_per_kg}/kg</p>
                </div>
              </div>
              <p className="text-xs text-rice-200/80 mt-3 pt-3 border-t border-white/10 leading-relaxed">
                💡 {rec.explanation}
              </p>
              <div className="mt-4 flex gap-3">
                <Link href="/dashboard/farmer/market-opportunities" className="btn-onhero text-xs">
                  {t('viewFull') || 'View Full Market Analysis'}
                </Link>
              </div>
            </div>
          )}

          {/* 3. WEATHER ADVISORY DIRECT CARD */}
          {weather && (
            <div className="rounded-xl border border-charcoal-900/10 p-4 bg-rice-50">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-sm text-charcoal-900 flex items-center gap-1.5">
                  <span>⛅</span> IMD Weather Advisory ({weather.location})
                </p>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  weather.severity === 'HIGH' || weather.severity === 'SEVERE' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'
                }`}>
                  {weather.severity} Risk
                </span>
              </div>
              <p className="text-xs font-semibold text-charcoal-800 mt-1">{weather.hazard} · {weather.time_window}</p>
              <p className="text-xs text-charcoal-600 mt-1 leading-relaxed">{weather.advisory}</p>
            </div>
          )}

          {/* 4. BUYERS DIRECT CARD */}
          {buyers && buyers.length > 0 && (
            <div className="rounded-xl border border-charcoal-900/10 p-4 bg-white">
              <h3 className="font-bold text-charcoal-900 text-sm mb-2">Open Bulk Demand</h3>
              <div className="space-y-2">
                {buyers.map((b: any) => (
                  <div key={b.id} className="flex justify-between items-center text-xs p-2.5 rounded-lg bg-gray-50 border border-gray-200">
                    <div>
                      <span className="font-bold text-charcoal-900">{b.crop_name}</span> · {b.quantity_kg.toLocaleString()} kg needed in {b.region}
                    </div>
                    <span className="font-bold text-leaf-700">Max ₹{b.max_price}/kg</span>
                  </div>
                ))}
              </div>
              <Link href="/dashboard/farmer/opportunities" className="text-xs font-bold text-forest-700 hover:underline mt-2 inline-block">
                View All B2B Opportunities →
              </Link>
            </div>
          )}

          {/* Audio Replay & Navigation */}
          <div className="flex flex-wrap gap-2 pt-2 border-t border-charcoal-900/10">
            {response.response_text && ttsSupported() && (
              <button
                className="btn-secondary text-xs flex items-center gap-1.5"
                onClick={() => { if (speak(response.response_text, lang)) setPhase('speaking'); }}
              >
                <span>🔊</span> {t('playResponse') || 'Listen Again'}
              </button>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
