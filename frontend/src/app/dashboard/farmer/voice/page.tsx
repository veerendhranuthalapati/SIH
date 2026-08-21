'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { api } from '@/lib/api';
import { useState } from 'react';

const QUERIES: Record<string, string[]> = {
  en: ['Where should I sell my tomatoes?', 'What are tomato prices?', 'Track my order'],
  hi: ['Main apne tamatar kahan bechun?', 'Tamatar ki keemat kya hai?'],
  kn: ['ನನ್ನ ಟೊಮ್ಯಾಟೊವನ್ನು ಎಲ್ಲಿ ಮಾರಬೇಕು?', 'ಟೊಮ್ಯಾಟೊ ಬೆಲೆ ಎಷ್ಟು?'],
};

export default function VoicePage() {
  const [language, setLanguage] = useState('en');
  const [text, setText] = useState('Where should I sell my tomatoes?');
  const [response, setResponse] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await api.voice(text, language);
      setResponse(data);
    } catch {
      setResponse({ response_text: 'Voice service unavailable. Check backend connection.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold">Voice Interface</h1>
      <p className="text-gray-600 mt-1">English, Hindi, and Kannada support (mock STT/TTS in dev)</p>

      <form onSubmit={handleSubmit} className="mt-6 card space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">Language</label>
          <select className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="kn">Kannada</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Speak or type</label>
          <textarea className="input h-24" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          {(QUERIES[language] || QUERIES.en).map((q) => (
            <button key={q} type="button" className="btn-secondary text-xs" onClick={() => setText(q)}>
              {q}
            </button>
          ))}
        </div>
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? 'Processing...' : 'Ask KISANLINK AI'}
        </button>
      </form>

      {response && (
        <div className="mt-6 space-y-4">
          <div className="card bg-kisan-50">
            <p className="text-sm text-gray-500">Intent: {response.intent}</p>
            <p className="text-lg mt-2">{response.response_text}</p>
          </div>
          {response.recommendation && (
            <div className="card">
              <h3 className="font-semibold">Full Recommendation</h3>
              <p className="mt-2 text-gray-700">{response.recommendation.explanation}</p>
              <p className="mt-2 font-medium text-kisan-700">
                Net: ₹{response.recommendation.expected_net_per_kg}/kg → {response.recommendation.recommended_market_city}
              </p>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
