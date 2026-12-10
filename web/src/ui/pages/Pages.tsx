/**
 * The three pages of the website as empty frames (UI-1, UI-26, UI-29, UI-31). The settings, search
 * and custom resolution features fill them; the shell owns only the frame and the way between them.
 *
 * Placeholder until the settings feature exists: the Settings page shows only the `Custom
 * resolution` link entry (SET-11), so that its page can be reached.
 */
import { useApp } from '../context';
import { Icon } from '../icons/Icon';
import { PageFrame } from './PageFrame';

export function SettingsPage({ hidden }: { hidden: boolean }) {
  const { settings, navigation } = useApp();
  return (
    <PageFrame id="settings-page" backId="settings-back" title="Settings" titleId="settings-title" hidden={hidden}>
      {settings.value.shadeResolution === 'Custom' && (
        <button
          type="button"
          class="entry link-entry"
          data-testid="setting-custom-resolution"
          onClick={() => navigation.open('custom-resolution')}
        >
          <span>Custom resolution</span>
          <Icon name="chevron_right" />
        </button>
      )}
    </PageFrame>
  );
}

export function CustomResolutionPage({ hidden }: { hidden: boolean }) {
  return (
    <PageFrame
      id="custom-resolution-page"
      backId="custom-resolution-back"
      title="Custom resolution"
      titleId="custom-resolution-title"
      hidden={hidden}
    />
  );
}

export function SearchPage({ hidden }: { hidden: boolean }) {
  return <PageFrame id="search-page" backId="search-back" hidden={hidden} />;
}
