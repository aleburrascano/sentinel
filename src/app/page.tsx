// app/page.tsx

import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="relative w-full h-screen overflow-hidden">
      {/* Background Image */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: 'url("/Traffic.png")' }}
      >
        {/* Dark overlay */}
        <div className="absolute inset-0 bg-black opacity-60"></div>
      </div>

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center justify-center h-full text-center text-white px-6">
        <h1 className="text-5xl font-bold mb-4 tracking-wide">Sentinel</h1>
        <h2 className="text-xl mb-6">Real-Time Traffic Incident Response System</h2>
        <p className="italic mb-10">Because every second matters.</p>

        <Link href="/map">
          <button className="px-8 py-4 border border-white text-white hover:bg-white hover:text-black rounded-lg transition">
            Access Monitoring System
          </button>
        </Link>
      </div>
    </main>
  );
}
