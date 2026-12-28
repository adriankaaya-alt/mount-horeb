import React, { useEffect, useState } from 'react';
import { ArrowRight, Globe, HeartHandshake, Lock, MonitorSmartphone, Sun } from 'lucide-react';
import { SCRIPTURE_ENCOURAGEMENTS, type Lang } from '../shared/constants.ts';
import { tr } from '../lib/i18n.ts';
import { MountHorebMark } from './PortalUI.tsx';

export function SanctuaryLanding({
  lang,
  onToggleLang,
  onSignIn,
  signingIn,
  error,
}: {
  lang: Lang;
  onToggleLang: () => void;
  onSignIn: () => void;
  signingIn: boolean;
  error: string | null;
}) {
  const t = tr(lang);
  const [verseIdx, setVerseIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setVerseIdx((prev) => (prev + 1) % SCRIPTURE_ENCOURAGEMENTS.length);
    }, 9000);
    return () => clearInterval(id);
  }, []);

  const verse = SCRIPTURE_ENCOURAGEMENTS[verseIdx];

  return (
    <div className="min-h-screen flex flex-col sanctuary-horizon text-[#1B241F]">
      {/* Strict 3-Zone Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8 border-b border-[#E1E5DF]/80">
        <a
          href="#top"
          className="font-serif text-2xl font-semibold tracking-tight text-[#1B241F] whitespace-nowrap shrink-0"
        >
          {t.brand}
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm text-[#54635B]">
          <a href="#mission" className="hover:text-[#1B241F] transition-colors whitespace-nowrap shrink-0">
            {lang === 'en' ? 'Our Mission' : 'Dhamira Yetu'}
          </a>
          <a href="#care" className="hover:text-[#1B241F] transition-colors whitespace-nowrap shrink-0">
            {lang === 'en' ? 'Care & Stewardship' : 'Malezi na Fedha'}
          </a>
          <a href="#access" className="hover:text-[#1B241F] transition-colors whitespace-nowrap shrink-0">
            {lang === 'en' ? 'Android & Windows' : 'Simu na Kompyuta'}
          </a>
          <button
            type="button"
            onClick={onToggleLang}
            className="hover:text-[#245440] transition-colors whitespace-nowrap shrink-0 font-medium"
          >
            {t.langSwitch}
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#245440] text-white text-sm font-medium hover:bg-[#1A3E2F] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {signingIn ? t.signingIn : t.signIn}
          </button>
        </div>
      </header>

      {/* Main Hero */}
      <main id="top" className="flex-1 w-full max-w-6xl mx-auto px-6 py-12 md:py-20">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="flex items-center gap-3 text-xs tracking-wide text-[#54635B]">
              <span>{t.brandFull}</span>
              <span aria-hidden="true">·</span>
              <span>{lang === 'en' ? 'Online Management Portal' : 'Mfumo wa Mtandaoni'}</span>
            </div>

            <h1 className="font-serif text-5xl sm:text-6xl lg:text-[64px] leading-[1.06] font-semibold text-[#1B241F] max-w-2xl">
              {lang === 'en'
                ? 'Restored in spirit, faithful in every record.'
                : 'Kuhuishwa rohoni, waaminifu katika kila kumbukumbu.'}
            </h1>

            <p className="text-base sm:text-lg text-[#54635B] max-w-xl leading-relaxed">
              {lang === 'en'
                ? 'A peaceful, centralized workspace for patient registration, spiritual care, financial accountability, feedback, and quarterly ministry reporting — accessible securely from Android phones and Windows computers.'
                : 'Mfumo mtulivu wa pamoja kwa ajili ya usajili wa wagonjwa, huduma za kiroho, uwazi wa fedha, maoni na ripoti za miezi mitatu — unaofunguka kwa usalama kwenye simu za Android na kompyuta za Windows.'}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="min-h-[48px] inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-[#245440] text-white text-sm font-medium hover:bg-[#1A3E2F] transition-colors disabled:opacity-60"
              >
                <span>{signingIn ? t.signingIn : lang === 'en' ? 'Enter Staff Portal' : 'Ingia Kwenye Mfumo'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onToggleLang}
                className="min-h-[48px] inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-[#CBD3C8] bg-white text-[#1B241F] text-sm font-medium hover:bg-[#F1F4F0] transition-colors md:hidden"
              >
                <Globe className="w-4 h-4 text-[#245440]" />
                <span>{t.langSwitch}</span>
              </button>
            </div>

            {error && (
              <div className="p-3.5 rounded-lg border border-[#A62E2E]/30 bg-[#FBECEC] text-sm text-[#A62E2E] max-w-xl">
                {error}
              </div>
            )}
          </div>

          {/* Serene Mount Horeb Illustrated Sanctuary Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[#E1E5DF] bg-white overflow-hidden">
              <div className="px-6 pt-8 pb-6 bg-gradient-to-b from-[#EFF4F0] to-white flex flex-col items-center text-center">
                <MountHorebMark className="w-16 h-16 text-[#245440] mb-4" />
                {/* Peaceful atmospheric horizon artwork */}
                <svg
                  viewBox="0 0 400 130"
                  className="w-full h-28"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <circle cx="200" cy="78" r="46" fill="#F9F3E6" />
                  <circle cx="200" cy="78" r="30" fill="#EEDFB9" opacity="0.55" />
                  <path d="M0 112L78 58L138 92L214 34L286 88L334 62L400 112V130H0V112Z" fill="#DCE6DF" />
                  <path d="M0 118L92 72L168 106L238 58L322 98L400 76V130H0V118Z" fill="#245440" fillOpacity="0.16" />
                  <path d="M0 122C90 108 180 126 270 112C330 103 370 110 400 116V130H0V122Z" fill="#245440" fillOpacity="0.28" />
                </svg>
              </div>

              <div className="px-7 py-6 border-t border-[#E1E5DF] space-y-4">
                <p className="font-serif italic text-xl sm:text-[22px] leading-snug text-[#1B241F]">
                  “{lang === 'en' ? verse.en : verse.sw}”
                </p>
                <div className="flex items-center justify-between text-xs text-[#54635B]">
                  <span className="font-medium text-[#9A7B3E]">{verse.ref}</span>
                  <div className="flex items-center gap-1.5">
                    {SCRIPTURE_ENCOURAGEMENTS.map((v, i) => (
                      <button
                        key={v.ref}
                        type="button"
                        onClick={() => setVerseIdx(i)}
                        aria-label={`Read ${v.ref}`}
                        className={`h-1.5 rounded-full transition-all ${
                          i === verseIdx ? 'w-5 bg-[#245440]' : 'w-1.5 bg-[#CBD3C8]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Mission Pillars */}
        <section id="mission" className="mt-20 pt-12 border-t border-[#E1E5DF]">
          <div className="grid md:grid-cols-3 gap-10" id="care">
            <div className="space-y-2.5">
              <Sun className="w-5 h-5 text-[#9A7B3E]" />
              <h2 className="font-serif text-2xl font-semibold text-[#1B241F]">
                {lang === 'en' ? 'Spiritual Care & Prayer' : 'Huduma za Kiroho na Maombi'}
              </h2>
              <p className="text-sm text-[#54635B] leading-relaxed">
                {lang === 'en'
                  ? 'Dedicated spiritual care logs, appointments, and follow-up feedback designed around compassion, confidentiality, and renewal.'
                  : 'Kumbukumbu maalum za huduma za kiroho, miadi na maoni ya ufuatiliaji zilizojengwa kwa huruma, usiri na faraja.'}
              </p>
            </div>

            <div className="space-y-2.5">
              <HeartHandshake className="w-5 h-5 text-[#245440]" />
              <h2 className="font-serif text-2xl font-semibold text-[#1B241F]">
                {lang === 'en' ? 'Transparent Stewardship' : 'Uwazi wa Fedha'}
              </h2>
              <p className="text-sm text-[#54635B] leading-relaxed">
                {lang === 'en'
                  ? 'Centralized PostgreSQL records in Tanzanian Shillings (TSh) with accurate balances, cash reconciliation, and separated expense approvals.'
                  : 'Kumbukumbu za pamoja katika Shilingi za Kitanzania (TSh) zenye mahesabu sahihi ya salio, uhakiki wa fedha taslimu na idhini za matumizi.'}
              </p>
            </div>

            <div className="space-y-2.5" id="access">
              <MonitorSmartphone className="w-5 h-5 text-[#23527C]" />
              <h2 className="font-serif text-2xl font-semibold text-[#1B241F]">
                {lang === 'en' ? 'Android & Windows Ready' : 'Android na Windows'}
              </h2>
              <p className="text-sm text-[#54635B] leading-relaxed">
                {lang === 'en'
                  ? 'Opens smoothly in any browser on Android phones, tablets, and Windows PCs — install it directly to your home screen or desktop.'
                  : 'Inafunguka kwa urahisi kwenye vivinjari vya simu za Android, tableti na kompyuta za Windows — unaweza kuiweka kwenye skrini kuu.'}
              </p>
            </div>
          </div>
        </section>

        {/* Quiet Security Note */}
        <section className="mt-14 pt-8 border-t border-[#E1E5DF] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#54635B]">
          <div className="inline-flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-[#245440]" />
            <span>
              {lang === 'en'
                ? 'Authorized staff only · Strict role-based access control · No public registration · 15-minute session timeout.'
                : 'Wafanyakazi walioidhinishwa pekee · Ruhusa kali kulingana na jukumu · Hakuna usajili wa umma.'}
            </span>
          </div>
          <span>© {new Date().getFullYear()} {t.brandFull}</span>
        </section>
      </main>
    </div>
  );
}
