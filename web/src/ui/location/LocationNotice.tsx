/**
 * The location notices (LOC-8, UI-12, UI-22, WEB-13): one text on an Ink surface, in Paper, as wide
 * as its content; on the website without an action. The region is a polite status message that is
 * always there, so that screen readers announce each notice when it appears (UI-46); a new notice
 * replaces the one shown.
 */
import { useApp } from '../context';
import './location.css';

export function LocationNotice() {
  const { location } = useApp();
  const notice = location.notice.value;
  return (
    <div class="location-notice-region" role="status" aria-live="polite">
      {notice !== null && (
        <p key={notice.seq} class="location-notice" data-testid="location-notice">
          {notice.text}
        </p>
      )}
    </div>
  );
}
