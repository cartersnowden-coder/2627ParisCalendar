import { Phone } from "@phosphor-icons/react";
import "./emergencyNumbers.css";

function Call({ label, number }: { label: string; number: string }) {
  return (
    <a
      href={`tel:${number.replaceAll(" ", "")}`}
      aria-label={`Call ${label} at ${number}`}
    >
      <span>{label}</span>
      <strong>
        <Phone size={18} weight="fill" aria-hidden="true" />
        {number}
      </strong>
    </a>
  );
}

export default function EmergencyNumbers() {
  return (
    <section className="emergency-numbers" aria-label="Emergency phone numbers">
      <p>For police, fire or EMS, call local services first.</p>
      <div className="emergency-priority">
        <Call label="Paris" number="112" />
        <Call label="Manchester" number="999" />
      </div>
      <Call label="Spurs Security · Mindy Corr" number="+1 210 529 4510" />
      <div className="emergency-cities">
        <article aria-label="Paris emergency numbers">
          <h2>
            Paris <span>France</span>
          </h2>

          <div className="emergency-direct">
            <Call label="Police" number="17" />
            <Call label="Fire" number="18" />
            <Call label="EMS (SAMU)" number="15" />
          </div>
          <Call label="U.S. Embassy Paris" number="+33 1 43 12 22 22" />
          <p>After hours, press 9 after the greeting.</p>
        </article>
        <article aria-label="Manchester emergency numbers">
          <h2>
            Manchester <span>United Kingdom</span>
          </h2>
          <p>
            Call <b>999</b> and ask for police, fire or an ambulance (EMS).
          </p>
          <Call label="Alternate emergency line" number="112" />
          <Call label="U.S. Embassy London" number="+44 20 7499 9000" />
          <p>For U.S. citizens in Manchester, including after hours.</p>
        </article>
      </div>
    </section>
  );
}
