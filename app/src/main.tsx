import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './ui/look.css';
import './ui/app.css';
import { render } from 'preact';
import { connect } from './platform/connect';
import { followAltitude } from './state/altitude';
import { keepState, restore } from './state/kept';
import { keepSettings, restoreSettings } from './state/settings';
import { App } from './ui/App';
import { measurePauses } from './ui/pause';
import { startReadingHeights } from './work/heights';

measurePauses();
const port = connect();
restoreSettings(port.settings);
keepSettings(port);
restore(port);
keepState(port);
render(<App port={port} altitude={followAltitude(port, startReadingHeights())} />, document.body);
