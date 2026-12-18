import React, { useState } from 'react';
import {
  Brain,
  DollarSign,
  Sparkles,
  Megaphone,
  Users,
  Eye,
  Database,
  Compass,
  ArrowRight,
  CheckCircle2,
  Menu,
  X,
  TrendingUp,
  Clock,
  Zap,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';

const FEATURES = [
  {
    icon: DollarSign,
    title: 'Pricing Tracking',
    description:
      'Detect tier restructures, seat-price adjustments, and hidden enterprise paywall changes the moment they go live.',
    tag: 'Real-time diffs',
    accent: 'from-blue-500/20 to-indigo-500/20',
    iconColor: 'text-blue-400',
  },
  {
    icon: Sparkles,
    title: 'Feature Updates',
    description:
      'Capture changelog entries, beta launches, and documentation updates to see where competitor R&D is heading.',
    tag: 'Product velocity',
    accent: 'from-indigo-500/20 to-purple-500/20',
    iconColor: 'text-indigo-400',
  },
  {
    icon: Megaphone,
    title: 'Marketing Changes',
    description:
      'Monitor hero copy rewrites, new landing pages, and positioning shifts to understand who they are targeting next.',
    tag: 'Messaging shifts',
    accent: 'from-purple-500/20 to-fuchsia-500/20',
    iconColor: 'text-purple-400',
  },
  {
    icon: Users,
    title: 'Hiring Signals',
    description:
      'Track engineering, AI, and GTM job postings to predict unannounced product lines months before launch.',
    tag: 'Leading indicators',
    accent: 'from-sky-500/20 to-blue-500/20',
    iconColor: 'text-sky-400',
  },
];

const STEPS = [
  {
    number: '01',
    icon: Eye,
    title: 'Monitor',
    description:
      'Our autonomous agents continuously watch competitor pricing pages, changelogs, careers boards, and marketing sites.',
  },
  {
    number: '02',
    icon: Database,
    title: 'Remember',
    description:
      'Every micro-change is indexed into Hindsight AI Memory with full historical context, timestamps, and semantic links.',
  },
  {
    number: '03',
    icon: Compass,
    title: 'Discover',
    description:
      'AI connects months of seemingly unrelated moves to surface long-term competitor strategies before they hit the market.',
  },
];

const MEMORY_SCENARIOS = [
  {
    id: 'acme',
    company: 'Acme Cloud',
    strategy: 'Pivoting from SMB DevTool to Enterprise AI Platform',
    confidence: '94% Pattern Match',
    events: [
      {
        date: 'Jan 14',
        type: 'Hiring Signal',
        detail: 'Posted 6 Senior ML Infrastructure & SOC2 Compliance roles.',
        color: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
      },
      {
        date: 'Mar 02',
        type: 'Pricing Tracking',
        detail: 'Removed $19/mo Starter tier; introduced "Custom Enterprise" gate.',
        color: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
      },
      {
        date: 'May 19',
        type: 'Marketing Change',
        detail: 'Rewrote homepage H1 from "Fast APIs" to "Autonomous Enterprise Workflows".',
        color: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
      },
    ],
    insight:
      'Hindsight Memory linked Q1 compliance hiring with Q2 pricing removal to predict their upmarket enterprise launch 11 weeks before their press release.',
  },
  {
    id: 'nova',
    company: 'NovaOps',
    strategy: 'Preparing Usage-Based Billing & Self-Serve Expansion',
    confidence: '89% Pattern Match',
    events: [
      {
        date: 'Feb 08',
        type: 'Feature Update',
        detail: 'Shipped granular API metering & usage dashboard in v2.4 changelog.',
        color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
      },
      {
        date: 'Apr 11',
        type: 'Hiring Signal',
        detail: 'Hired Head of Product-Led Growth from a usage-based SaaS leader.',
        color: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
      },
      {
        date: 'Jun 03',
        type: 'Pricing Tracking',
        detail: 'Added "Pay-as-you-go" calculator widget on staging pricing page.',
        color: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
      },
    ],
    insight:
      'By remembering their Q1 metering release alongside PLG leadership hiring, Hindsight flagged an imminent shift away from annual seat contracts.',
  },
];

export default function App() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeScenario, setActiveScenario] = useState('acme');
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const currentScenario =
    MEMORY_SCENARIOS.find((s) => s.id === activeScenario) || MEMORY_SCENARIOS[0];

  const handleWaitlist = (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
    setEmail('');
  };

  return (
    <div className="min-h-screen bg-[#07080d] text-slate-100 relative overflow-x-hidden">
      {/* Ambient background gradients */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-[500px] w-[500px] rounded-full bg-blue-600/10 blur-[130px]" />
        <div className="absolute top-1/3 -right-32 h-[450px] w-[450px] rounded-full bg-purple-600/10 blur-[130px]" />
        <div className="absolute bottom-0 left-1/3 h-[400px] w-[400px] rounded-full bg-indigo-600/10 blur-[140px]" />
      </div>

      {/* 1. Navbar */}
      <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#07080d]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <a href="#" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 shadow-lg shadow-indigo-500/20 transition-transform duration-300 group-hover:scale-105">
              <Brain className="h-5 w-5 text-white" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-white">
              Competitive Intelligence{' '}
              <span className="bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
                Agent
              </span>
            </span>
          </a>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-300">
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#hindsight-memory" className="hover:text-white transition-colors">
              Hindsight Memory
            </a>
            <a
              href="#get-started"
              className="rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 hover:from-blue-500 hover:to-purple-500 transition-all"
            >
              Get Started
            </a>
          </nav>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Nav */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/[0.06] bg-[#0b0d16] px-6 py-4 space-y-3">
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-medium text-slate-300 hover:text-white"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-medium text-slate-300 hover:text-white"
            >
              How It Works
            </a>
            <a
              href="#hindsight-memory"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-medium text-slate-300 hover:text-white"
            >
              Hindsight Memory
            </a>
            <a
              href="#get-started"
              onClick={() => setMobileMenuOpen(false)}
              className="block w-full text-center rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2.5 text-sm font-semibold text-white"
            >
              Get Started
            </a>
          </div>
        )}
      </header>

      <main className="relative z-10">
        {/* 2. Hero Section */}
        <section className="mx-auto max-w-6xl px-6 pt-20 pb-24 md:pt-28 md:pb-32 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1.5 text-xs font-medium text-indigo-300 mb-8">
            <Zap className="h-3.5 w-3.5 text-indigo-400" />
            <span>Powered by Hindsight AI Memory</span>
          </div>

          <h1 className="mx-auto max-w-4xl text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-white leading-[1.08]">
            Your Competitors Move.{' '}
            <span className="bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
              We Remember.
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base sm:text-lg text-slate-400 leading-relaxed">
            Automatically track competitor pricing shifts, feature launches, marketing
            updates, and hiring trends. Hindsight AI Memory connects months of scattered
            signals to reveal their long-term strategy.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <a
              href="#get-started"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 hover:from-blue-500 hover:to-purple-500 hover:-translate-y-0.5 transition-all duration-200"
            >
              Start Monitoring Free
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="#hindsight-memory"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-7 py-3.5 text-sm font-semibold text-slate-200 hover:bg-white/[0.07] hover:border-white/20 transition-all duration-200"
            >
              Explore Hindsight Memory
            </a>
          </div>

          {/* Live Signal Preview Card */}
          <div className="mx-auto mt-16 max-w-4xl rounded-2xl border border-white/[0.08] bg-[#0c0e17]/90 p-5 sm:p-6 shadow-2xl shadow-black/50 backdrop-blur-md text-left">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-4 mb-5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs font-medium text-slate-300">
                  Live Intelligence Feed
                </span>
              </div>
              <span className="text-xs text-slate-500">Updated 2m ago</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 hover:border-blue-500/30 transition-colors">
                <div className="flex items-center justify-between text-xs text-blue-400 mb-2">
                  <span className="font-semibold">Pricing Shift</span>
                  <Clock className="h-3.5 w-3.5" />
                </div>
                <p className="text-sm font-medium text-white">Acme Cloud</p>
                <p className="mt-1 text-xs text-slate-400">
                  Pro plan increased from $29 to $49/seat.
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 hover:border-purple-500/30 transition-colors">
                <div className="flex items-center justify-between text-xs text-purple-400 mb-2">
                  <span className="font-semibold">Hiring Signal</span>
                  <TrendingUp className="h-3.5 w-3.5" />
                </div>
                <p className="text-sm font-medium text-white">NovaOps</p>
                <p className="mt-1 text-xs text-slate-400">
                  4 new Enterprise AE roles opened in EMEA.
                </p>
              </div>

              <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/[0.07] p-4">
                <div className="flex items-center justify-between text-xs text-indigo-300 mb-2">
                  <span className="font-semibold">Memory Insight</span>
                  <Brain className="h-3.5 w-3.5" />
                </div>
                <p className="text-sm font-medium text-white">Pattern Detected</p>
                <p className="mt-1 text-xs text-indigo-200/80">
                  Upmarket enterprise pivot underway across Q1–Q2.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Features Section */}
        <section id="features" className="mx-auto max-w-6xl px-6 py-20 border-t border-white/[0.05]">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400 mb-3">
              Capabilities
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Every Competitor Signal, Captured Automatically
            </h2>
            <p className="mt-4 text-slate-400 text-sm sm:text-base">
              Stop manually checking competitor websites every week. Our agents monitor
              four high-signal channels around the clock.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="group relative rounded-2xl border border-white/[0.07] bg-[#0c0e17]/80 p-6 hover:border-indigo-500/40 hover:-translate-y-1 transition-all duration-300"
                >
                  <div
                    className={`mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${feature.accent} border border-white/[0.08]`}
                  >
                    <Icon className={`h-5 w-5 ${feature.iconColor}`} />
                  </div>
                  <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1.5">
                    {feature.tag}
                  </span>
                  <h3 className="text-lg font-semibold text-white mb-2">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. How It Works Section */}
        <section
          id="how-it-works"
          className="mx-auto max-w-6xl px-6 py-20 border-t border-white/[0.05]"
        >
          <div className="text-center max-w-2xl mx-auto mb-14">
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-400 mb-3">
              How It Works
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Monitor → Remember → Discover
            </h2>
            <p className="mt-4 text-slate-400 text-sm sm:text-base">
              Turn noisy daily updates into a compounding strategic advantage.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="relative rounded-2xl border border-white/[0.07] bg-white/[0.02] p-7 hover:bg-white/[0.04] transition-colors"
                >
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/20 to-purple-500/20 border border-indigo-500/30">
                      <Icon className="h-5 w-5 text-indigo-300" />
                    </div>
                    <span className="text-2xl font-bold text-white/10">
                      {step.number}
                    </span>
                  </div>
                  <h3 className="text-xl font-semibold text-white mb-2.5 flex items-center gap-2">
                    {step.title}
                    {idx < STEPS.length - 1 && (
                      <ChevronRight className="hidden md:inline h-4 w-4 text-slate-600" />
                    )}
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. Hindsight Memory Section */}
        <section
          id="hindsight-memory"
          className="mx-auto max-w-6xl px-6 py-20 border-t border-white/[0.05]"
        >
          <div className="grid gap-12 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-xs font-medium text-purple-300 mb-5">
                <Brain className="h-3.5 w-3.5" />
                <span>Hindsight AI Memory</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
                Connect the Dots Across Months of Activity
              </h2>
              <p className="mt-4 text-slate-400 text-sm sm:text-base leading-relaxed">
                Most tools only send you isolated alerts. Hindsight AI Memory retains
                every historical change and correlates hiring, pricing, and messaging
                shifts to uncover hidden competitor strategies.
              </p>

              <div className="mt-8 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Select a competitor memory trace:
                </p>
                <div className="flex flex-wrap gap-3">
                  {MEMORY_SCENARIOS.map((scenario) => (
                    <button
                      key={scenario.id}
                      onClick={() => setActiveScenario(scenario.id)}
                      className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-all ${
                        activeScenario === scenario.id
                          ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg shadow-indigo-500/20'
                          : 'border border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]'
                      }`}
                    >
                      {scenario.company}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-white/[0.08] bg-[#0c0e17] p-6 sm:p-8 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-4 mb-6">
                  <div>
                    <span className="text-xs text-slate-500">Competitor</span>
                    <h3 className="text-lg font-semibold text-white">
                      {currentScenario.company}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {currentScenario.confidence}
                  </span>
                </div>

                {/* Timeline Events */}
                <div className="space-y-4">
                  {currentScenario.events.map((ev, index) => (
                    <div
                      key={index}
                      className="flex items-start gap-4 rounded-xl border border-white/[0.05] bg-white/[0.02] p-4"
                    >
                      <div className="min-w-[56px] text-xs font-mono text-slate-400 pt-0.5">
                        {ev.date}
                      </div>
                      <div className="flex-1">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium mb-1.5 ${ev.color}`}
                        >
                          {ev.type}
                        </span>
                        <p className="text-sm text-slate-200">{ev.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Synthesized Strategy */}
                <div className="mt-6 rounded-xl border border-indigo-500/30 bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-purple-500/10 p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300 mb-1.5">
                    <Brain className="h-4 w-4" />
                    Discovered Strategy
                  </div>
                  <p className="text-base font-semibold text-white mb-1">
                    {currentScenario.strategy}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {currentScenario.insight}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CTA / Get Started Section */}
        <section id="get-started" className="mx-auto max-w-4xl px-6 py-20">
          <div className="rounded-3xl border border-indigo-500/25 bg-gradient-to-b from-indigo-500/10 to-purple-500/5 p-8 sm:p-12 text-center backdrop-blur-md">
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
              Never Miss a Strategic Move Again
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm sm:text-base text-slate-300">
              Start tracking your top competitors with Hindsight AI Memory in under 60
              seconds.
            </p>

            {submitted ? (
              <div className="mt-8 inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-3 text-sm font-medium text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
                You&apos;re on the early access list! We&apos;ll reach out shortly.
              </div>
            ) : (
              <form
                onSubmit={handleWaitlist}
                className="mx-auto mt-8 flex max-w-md flex-col sm:flex-row gap-3"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your work email"
                  className="flex-1 rounded-xl border border-white/10 bg-[#07080d]/80 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 hover:from-blue-500 hover:to-purple-500 transition-all"
                >
                  Get Started
                </button>
              </form>
            )}
          </div>
        </section>
      </main>

      {/* 6. Footer */}
      <footer className="relative z-10 border-t border-white/[0.06] bg-[#06070b]">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-6 py-8 text-sm text-slate-500">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-indigo-400" />
            <span className="font-medium text-slate-300">
              Competitive Intelligence Agent
            </span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#features" className="hover:text-slate-300 transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-300 transition-colors">
              How It Works
            </a>
            <a href="#hindsight-memory" className="hover:text-slate-300 transition-colors">
              Hindsight Memory
            </a>
          </div>
          <p className="text-xs text-slate-600">
            © {new Date().getFullYear()} Competitive Intelligence Agent. Demo Build.
          </p>
        </div>
      </footer>
    </div>
  );
}
