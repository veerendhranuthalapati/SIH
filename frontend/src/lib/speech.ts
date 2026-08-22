'use client';

/**
 * Speech providers for Ask KISANLINK.
 *
 * STT: Web Speech API (SpeechRecognition) — real microphone capture and
 * transcription built into Chromium browsers. No audio leaves the device
 * except through the browser vendor's speech service; no recordings stored.
 * TTS: Web Speech Synthesis — speaks the exact backend response text.
 *
 * If a capability is unavailable the UI falls back to typed input / readable
 * text. No mocked transcripts or audio anywhere.
 */

import type { Lang } from './i18n';

export const SR_LANGS: Record<Lang, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  kn: 'kn-IN',
  te: 'te-IN',
};

type SRType = any;

export function sttSupported(): boolean {
  return typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
}

export function ttsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export interface RecognizerHandle {
  stop: () => void;
}

/** Start one utterance capture. Resolves via callbacks; never throws. */
export function listenOnce(opts: {
  lang: Lang;
  onPartial?: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (code: string) => void;
  onEnd: () => void;
}): RecognizerHandle | null {
  if (!sttSupported()) return null;
  const Ctor = ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) as SRType;
  const rec = new Ctor();
  rec.lang = SR_LANGS[opts.lang] ?? 'en-IN';
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  rec.continuous = false;

  rec.onresult = (e: any) => {
    let final = '';
    let partial = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) final += r[0].transcript;
      else partial += r[0].transcript;
    }
    if (partial && opts.onPartial) opts.onPartial(partial);
    if (final) opts.onFinal(final.trim());
  };
  rec.onerror = (e: any) => opts.onError(e?.error || 'unknown');
  rec.onend = () => opts.onEnd();

  try {
    rec.start();
  } catch {
    opts.onError('start-failed');
    return null;
  }
  return { stop: () => { try { rec.stop(); } catch { /* already stopped */ } } };
}

/** Speak text aloud in the farmer's language. Returns false when unsupported. */
export function speak(text: string, lang: Lang): boolean {
  if (!ttsSupported()) return false;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = SR_LANGS[lang];
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking() {
  if (ttsSupported()) {
    try { window.speechSynthesis.cancel(); } catch { /* noop */ }
  }
}
