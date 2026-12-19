import { Export, X } from "@phosphor-icons/react";
import { useNativeDialog } from "./useNativeDialog";

export default function HomeScreenGuide({ onClose }: { onClose: () => void }) {
  const dialog = useNativeDialog(true);
  return (
    <dialog
      ref={dialog}
      className="install-dialog"
      aria-labelledby="install-title"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="install-content">
        <button
          className="icon-button install-close"
          aria-label="Close Home Screen guide"
          onClick={onClose}
        >
          <X size={22} />
        </button>
        <img
          className="install-icon"
          src="/apple-touch-icon.png"
          alt="Les Spurs primary logo"
          width="88"
          height="88"
        />
        <h2 id="install-title">Keep the calendar close</h2>
        <p>
          Add 2027 Global Games Calendar to your iPhone Home Screen for quick
          access to the shared schedule.
        </p>
        <ol>
          <li>
            Open this calendar in <strong>Safari</strong>.
          </li>
          <li>
            Open the browser menu if needed, then tap <strong>Share</strong>{" "}
            <Export size={18} aria-hidden="true" />.
          </li>
          <li>
            Choose <strong>Add to Home Screen</strong>. If it’s missing, look
            under <strong>Edit Actions</strong>.
          </li>
          <li>
            Keep <strong>Open as Web App</strong> on if shown, then tap{" "}
            <strong>Add</strong>.
          </li>
        </ol>
        <p className="helper-text">
          Your calendar tile will use the Les Spurs logo. An internet connection
          is needed to view the latest schedule.
        </p>
        <a
          href="https://support.apple.com/guide/iphone/iphea86e5236/ios"
          target="_blank"
          rel="noreferrer"
        >
          Apple’s iPhone instructions
        </a>
        <button className="primary-button full-button" onClick={onClose}>
          Got it
        </button>
      </div>
    </dialog>
  );
}
