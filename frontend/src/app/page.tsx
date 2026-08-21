import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <header className="bg-white border-b">
        <div className="max-w-6xl mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-kisan-600 rounded-lg flex items-center justify-center text-white font-bold">K</div>
            <span className="font-bold text-xl text-kisan-800">KISANLINK AI</span>
          </div>
          <Link href="/login" className="btn-primary">Sign in</Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-16">
        <div className="text-center max-w-3xl mx-auto">
          <span className="badge bg-kisan-100 text-kisan-800 mb-4">SIH 2026 · IHSIH009</span>
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 leading-tight">
            Know <span className="text-kisan-600">where</span>, <span className="text-kisan-600">when</span>, and <span className="text-kisan-600">how</span> to sell
          </h1>
          <p className="mt-6 text-lg text-gray-600">
            AI decision engine that maximizes expected net realization — not just the highest advertised price.
          </p>
          <div className="mt-8 flex flex-wrap gap-4 justify-center">
            <Link href="/login" className="btn-primary text-lg px-8 py-3">Start Demo</Link>
          </div>
        </div>

        <div className="mt-20 grid md:grid-cols-3 gap-6">
          {[
            { title: 'Net Realization Engine', desc: 'Compares price, logistics, and platform costs across Bengaluru, Mysuru, Hubballi, Hyderabad.' },
            { title: 'B2B Aggregation', desc: 'Combines Farmer A + B + C to fulfill 5,000 kg bulk orders with optimized pickup routes.' },
            { title: 'Explainable AI', desc: 'Every recommendation includes confidence, reasoning, and market comparisons.' },
          ].map((f) => (
            <div key={f.title} className="card">
              <h3 className="font-semibold text-lg text-kisan-800">{f.title}</h3>
              <p className="mt-2 text-gray-600 text-sm">{f.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-16 card bg-kisan-50 border-kisan-100">
          <h2 className="text-xl font-semibold text-kisan-900">Golden Path Demo</h2>
          <ol className="mt-4 space-y-2 text-gray-700 list-decimal list-inside">
            <li>Login as <strong>Ravi</strong> (farmer) → get AI selling recommendation for 1,500 kg tomatoes</li>
            <li>Login as <strong>B2B Buyer</strong> → aggregate 5,000 kg from 3 farmers</li>
            <li>Login as <strong>Logistics</strong> → optimize pickup route</li>
            <li>Track order delivery and view admin analytics</li>
          </ol>
        </div>
      </main>
    </div>
  );
}
