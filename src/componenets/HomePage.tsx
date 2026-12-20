import { ArrowRight, GraduationCap, ShieldCheck, Wrench } from 'lucide-react';
import type { UserRole } from '../types';

interface HomePageProps {
  onSelectPortal: (role: UserRole) => void;
}

const PORTALS: Array<{
  role: UserRole;
  title: string;
  description: string;
  cta: string;
  icon: typeof GraduationCap;
}> = [
  {
    role: 'student',
    title: 'Student Portal',
    description:
      'Report campus maintenance problems by selecting the exact RGUKT Basar building and track resolution progress in real time.',
    cta: 'Student Login',
    icon: GraduationCap,
  },
  {
    role: 'admin',
    title: 'Admin Portal',
    description:
      'Monitor building-level campus hotspots, inspect all submitted complaints, manage worker accounts, and review live analytics.',
    cta: 'Admin Login',
    icon: ShieldCheck,
  },
  {
    role: 'worker',
    title: 'Worker Portal',
    description:
      'View assigned complaints with exact building locations on the campus map, update task status, and record work remarks.',
    cta: 'Worker Login',
    icon: Wrench,
  },
];

export function HomePage({ onSelectPortal }: HomePageProps) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0B1F3A] flex flex-col">
      {/* Top Bar Contract: Single-line brand, concise nav links, 1 primary action */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0"
          >
            RGUKT Basar Heatmap
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#portals"
              className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0"
            >
              Portals
            </a>
            <a
              href="#workflow"
              className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onSelectPortal('student')}
            className="px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#122B4E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Report Issue
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section — Zero Images, Clean Navy & Teal Typographic Authority */}
        <section className="bg-gradient-to-b from-[#0B1F3A] via-[#0F2747] to-[#122B4E] text-white">
          <div className="max-w-6xl mx-auto px-6 py-20 lg:py-28">
            <div className="max-w-3xl space-y-6">
              <p className="text-sm font-medium tracking-wide text-teal-300">
                Rajiv Gandhi University of Knowledge Technologies · Basar
              </p>
              <h1 className="font-display text-[clamp(2.25rem,4.4vw,3.5rem)] font-bold leading-[1.1] tracking-tight text-white">
                Campus Heatmap of Problems
              </h1>
              <p className="text-base lg:text-lg leading-relaxed text-slate-200 max-w-2xl">
                A unified maintenance reporting and dispatch platform linking students, administrators, and technicians across RGUKT Basar with building-level issue tracking.
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-4">
                <a
                  href="#portals"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <span>Access Portals</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="#workflow"
                  className="inline-flex items-center px-5 py-3 rounded-lg border border-white/25 text-white text-sm font-medium hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  View Workflow
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Exactly Three Portal Cards */}
        <section id="portals" className="max-w-6xl mx-auto px-6 py-16 lg:py-20">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-[#0B1F3A]">
              Choose Your Portal
            </h2>
            <p className="mt-2 text-sm lg:text-base text-slate-600">
              Sign in with your role credentials. Access permissions are enforced securely on the server.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PORTALS.map((portal) => {
              const Icon = portal.icon;
              return (
                <div
                  key={portal.role}
                  className="flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-7 hover:border-[#0F766E]/60 transition-colors"
                >
                  <div>
                    <div className="w-11 h-11 rounded-lg bg-[#0B1F3A]/5 text-[#0F766E] flex items-center justify-center mb-5">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#0B1F3A]">
                      {portal.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                      {portal.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectPortal(portal.role)}
                    className="mt-7 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#0F766E] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{portal.cta}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Concise Workflow Section */}
        <section id="workflow" className="border-t border-slate-200 bg-white">
          <div className="max-w-6xl mx-auto px-6 py-16">
            <div className="max-w-xl mb-10">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                Resolution Workflow
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Every complaint is saved directly against a unique RGUKT Basar location ID without manual approval delays.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div>
                <div className="font-mono text-xs font-semibold text-[#0F766E] mb-2">01</div>
                <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                  Student Reports Problem
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Select a problem category and exact campus building from the verified RGUKT Basar directory.
                </p>
              </div>
              <div>
                <div className="font-mono text-xs font-semibold text-[#0F766E] mb-2">02</div>
                <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                  Admin Dispatches Technician
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Complaints appear immediately in Total Complaints and on the campus heatmap for skill-matched assignment.
                </p>
              </div>
              <div>
                <div className="font-mono text-xs font-semibold text-[#0F766E] mb-2">03</div>
                <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                  Worker Resolves On Site
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Assigned technicians see only their tasks and building hotspots, updating status and remarks live.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-[#F8FAFC]">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Campus Heatmap of Problems – RGUKT Basar</span>
          <span>Basar, Nirmal District, Telangana</span>
        </div>
      </footer>
    </div>
  );
}
