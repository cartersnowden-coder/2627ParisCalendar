import { ArrowLeft } from "@phosphor-icons/react";
import EmergencyNumbers from "./EmergencyNumbers";

export default function EmergencyPage({ onReturn }: { onReturn: () => void }) {
  return (
    <section className="emergency-page" aria-labelledby="emergency-page-title">
      <div className="emergency-page-header">
        <button className="emergency-return" onClick={onReturn}>
          <ArrowLeft size={19} />
          Return to calendar
        </button>
        <div className="emergency-title-row">
          <div>
            <p className="view-kicker">Critical information</p>
            <h1 id="emergency-page-title">Emergency</h1>
          </div>
        </div>
      </div>
      <EmergencyNumbers />
    </section>
  );
}
