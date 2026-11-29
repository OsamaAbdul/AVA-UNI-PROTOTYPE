import React from 'react';

const steps = [
  {
    title: 'See what you owe',
    body: 'Pick your name and view your school fees for the session. You only see what applies to you.',
  },
  {
    title: 'Pay in a few steps',
    body: 'Choose how you want to pay — bank transfer, card, or USSD. You will see the exact amount before you pay.',
  },
  {
    title: 'Keep your receipt',
    body: 'Once payment is confirmed, a receipt is ready straight away. You can print it or check it any time.',
  },
];

export const ProposalArchitectureView: React.FC = () => {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="rounded-2xl bg-black p-7 text-white sm:p-9">
        <p className="text-xs text-white/60">A simpler way to pay school fees</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
          See your fees. Pay. Get your receipt.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/70">
          Ave Maria University parents and students can check what is owed, pay securely, and keep a
          receipt that can be checked at any time — without long queues or paper teller slips.
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        {steps.map((step, index) => (
          <div key={step.title} className="rounded-2xl border border-black/15 bg-white p-6">
            <p className="text-xs text-black/45">Step {index + 1}</p>
            <h2 className="mt-2 text-base font-bold">{step.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-black/60">{step.body}</p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-black/15 bg-white p-6 sm:p-7">
        <h2 className="text-base font-bold">For university staff</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-black/60">
          Payments update automatically. The Bursary can see who has paid, who still needs to, and
          can download a simple report whenever it is needed.
        </p>
      </section>
    </div>
  );
};
