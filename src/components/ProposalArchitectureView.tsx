import React from 'react';
import { CheckCircle2, CreditCard, FileCheck2 } from 'lucide-react';

const steps = [
  {
    title: 'See what you owe',
    body: 'Pick your name and view your school fees for the session. You only see what applies to you.',
    icon: FileCheck2,
  },
  {
    title: 'Pay in a few steps',
    body: 'Choose how you want to pay — bank transfer, card, or USSD. You will see the exact amount before you pay.',
    icon: CreditCard,
  },
  {
    title: 'Keep your receipt',
    body: 'Once payment is confirmed, a receipt is ready straight away. You can print it or check it any time.',
    icon: CheckCircle2,
  },
];

export const ProposalArchitectureView: React.FC = () => {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="hero-panel p-5 sm:p-9">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-navy-700/40 blur-3xl" />
        <div className="relative z-10">
          <p className="hero-label">A simpler way to pay school fees</p>
          <h1 className="font-serif-display mt-3 text-2xl font-bold leading-tight tracking-tight sm:text-4xl">
            See your fees. Pay. Get your receipt.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/75 sm:text-base">
            Ave Maria University parents and students can check what is owed, pay securely, and keep a
            receipt that can be checked at any time — without long queues or paper teller slips.
          </p>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <div key={step.title} className="panel p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-50 text-navy-800">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-xs font-bold uppercase tracking-[0.12em] text-gold-600">
                  Step {index + 1}
                </span>
              </div>
              <h2 className="font-serif-display mt-4 text-lg font-bold text-navy-950">
                {step.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.body}</p>
            </div>
          );
        })}
      </div>

      <section className="panel flex flex-wrap items-center justify-between gap-4 p-6 sm:p-7">
        <div className="min-w-0 max-w-2xl">
          <h2 className="font-serif-display text-lg font-bold text-navy-950">For university staff</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Payments update automatically. The Bursary can see who has paid, who still needs to,
            add new fees, and download a simple report whenever it is needed.
          </p>
        </div>
        <span className="rounded-full border border-navy-200 bg-navy-50 px-4 py-2 text-xs font-semibold text-navy-800">
          Built for the Bursary
        </span>
      </section>
    </div>
  );
};
