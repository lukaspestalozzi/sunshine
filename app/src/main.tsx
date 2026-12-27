import '@fontsource-variable/atkinson-hyperlegible-mono/wght.css';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './ui/look.css';
import './ui/app.css';
import { render } from 'preact';
import { connect } from './platform/connect';
import { followAltitude } from './state/altitude';
import { keepState, restore } from './state/kept';
import { ElevationRequests } from './state/requests';
import { keepSettings, limitKeptTiles, restoreSettings } from './state/settings';
import { followSun } from './state/sun';
import { lookAgain } from './state/time';
import { App } from './ui/App';
import { measurePauses } from './ui/pause';
import { startReadingHeights } from './work/heights';

const port = connect();
restoreSettings(port.settings);
measurePauses();
keepSettings(port);
limitKeptTiles(port);
restore(port);
keepState(port);
const requests = new ElevationRequests(port);
const altitude = followAltitude(port, requests, startReadingHeights());
// It can be another day by then.
document.addEventListener('visibilitychange', lookAgain);
render(<App port={port} {...altitude} sun={followSun(port, requests)} />, document.body);
