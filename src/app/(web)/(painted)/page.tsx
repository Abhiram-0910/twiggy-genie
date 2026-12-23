import { AskBox } from '@/components/AskBox';
import { Plate } from '@/components/Plate';

export default function HomePage() {
  return (
    <section className="home">
      <div className="rays" aria-hidden="true" />
      <div className="hero wrap">
        <div>
          <h1 className="sign">
            <span>Proof</span> <span>before yes</span>
          </h1>
          <p className="lead">
            Say what you can&apos;t eat and what you&apos;ll spend. Genie checks every dish in code and shows you the bill.
            Nothing is ordered until you say yes.
          </p>
          <AskBox />
        </div>
        <Plate />
      </div>
      <div className="floor" aria-hidden="true"><i /></div>
    </section>
  );
}
