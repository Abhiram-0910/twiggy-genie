import Link from 'next/link';
import { Frame } from '@/components/frame/Frame';
import { Genie } from '@/components/parts/Genie';

export default function NotFound() {
  return (
    <Frame
      label="What now"
      stage={<section className="view page"><h1 className="big">Nothing cooks here</h1><p className="lead">This address does not exist. The link may be old, or a letter is missing.</p><Genie className="empty-genie" /></section>}
      sheet={<div className="part"><h2>Hungry anyway?</h2><p className="soft">Say what you want, and you see the bill first.</p><div className="foot"><Link className="btn firm wide" href="/">Order something</Link><Link className="btn wide" href="/browse">Browse kitchens</Link></div></div>}
    />
  );
}
