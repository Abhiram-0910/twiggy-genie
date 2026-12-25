import Link from 'next/link';

export default function SiteNotFound() {
  return (
    <section className="site-wrap site-page">
      <div className="site-page-head">
        <h1 className="big">Nothing cooks at this address</h1>
        <p className="site-lead">
          This page does not exist. The link may be old, or a letter may be missing.
        </p>
      </div>
      <div className="site-actions">
        <Link className="btn firm" href="/">Go to home</Link>
        <Link className="btn" href="/order">Order with Genie</Link>
        <Link className="btn" href="/docs">Read the docs</Link>
        <Link className="btn" href="/assistants">For assistants</Link>
      </div>
    </section>
  );
}
