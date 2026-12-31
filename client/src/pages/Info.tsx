import { Link } from 'react-router';
import { buttonClass, useTitle } from '../components/ui.tsx';
import credits from '../lib/credits.json';
import { Journey } from './Home.tsx';

const ANSWERS: [string, string][] = [
  ['When do I get my deposit back?', 'As soon as the owner confirms that the item came back fine. The booking page shows the amount.'],
  ['What if I cancel?', 'Before the owner accepts, everything comes back. After that, everything still comes back until 2 days before the start. Later, half of the rent goes to the owner, and the deposit and delivery fee are always returned.'],
  ['What if something breaks?', 'The owner reports it with an amount, never more than the deposit. You can agree, or leave it to an admin who reads both sides.'],
  ['Can two people book the same days?', 'No. The dates are held for 10 minutes while you pay, and the database refuses a second booking for the same days.'],
  ['Do I pay real money here?', 'No. Rentzy is a portfolio project, so every payment is a test and nothing is delivered.'],
];

export function HowItWorks() {
  useTitle('How it works');
  return (
    <>
      <Journey title="From paying the deposit to getting it back" />
      <section className="wrap mt-24 grid gap-8 lg:grid-cols-[1fr_1.6fr]">
        <h2 className="text-3xl sm:text-5xl">Good to know</h2>
        <div className="divide-y divide-line border-y border-line">
          {ANSWERS.map(([question, answer]) => (
            <details key={question} className="group">
              <summary className="flex min-h-16 items-center justify-between gap-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">{question}<span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-xl bg-sunk text-2xl leading-none transition-transform group-open:rotate-45">+</span></summary>
              <p className="max-w-2xl pb-5 text-muted">{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <div className="wrap mt-14 flex flex-wrap gap-3"><Link to="/browse" className={buttonClass()}>Browse items</Link><Link to="/owner/items/new" className={buttonClass('outline')}>List an item</Link></div>
    </>
  );
}

interface Credit {
  file: string;
  title: string;
  author: string;
  license: string;
  source: string;
}
export function Credits() {
  useTitle('Photo credits');
  return (
    <div className="wrap max-w-3xl! pt-8 sm:pt-12">
      <h1 className="text-4xl">Photo credits</h1>
      <p className="mt-3 text-muted">The showcase photos come from Flickr, found through Google's Open Images collection. Each one is under the Creative Commons BY 2.0 license, and was cropped and made smaller. Thank you to the photographers. The items, prices, owners and reviews on this demo site are made up.</p>
      <ul className="mt-8 divide-y divide-line border-y border-line">
        {(credits as Credit[]).map((c) => <li key={c.file} className="py-3"><a href={c.source} target="_blank" rel="noreferrer" className="font-semibold break-words hover:text-brand">{c.title}</a><span className="block text-muted">{c.author}, {c.license}</span></li>)}
      </ul>
    </div>
  );
}
