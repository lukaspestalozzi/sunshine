import '@fontsource-variable/atkinson-hyperlegible-mono/wght.css';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './ui/look.css';
import './ui/app.css';
import { signal } from '@preact/signals';
import { render } from 'preact';
import { connect } from './platform/connect';
import { followAltitude } from './state/altitude';
import { keepState, restore } from './state/kept';
import { followMaps } from './state/maps';
import { MyLocation } from './state/my-location';
import { followOverlay } from './state/overlay';
import { ElevationRequests } from './state/requests';
import { Regions } from './state/regions';
import { Search } from './state/search';
import { keepSettings, limitKeptTiles, restoreSettings } from './state/settings';
import { followSunOnSlope } from './state/slope';
import { followSun } from './state/sun';
import { lookAgain } from './state/time';
import { followVisibleArea } from './state/view';
import { App } from './ui/App';
import { isMapOpen } from './ui/layout';
import { jumpTo } from './ui/motion';
import { measurePauses } from './ui/pause';
import { startReadingHeights } from './work/heights';

const port = connect();
restoreSettings(port.settings);
measurePauses();
keepSettings(port);
limitKeptTiles(port);
restore(port);
keepState(port);
followVisibleArea(isMapOpen(port.trail));
const requests = new ElevationRequests(port);
const groundHere = followAltitude(port, requests, startReadingHeights());
const sun = followSun(port, requests);
const sunOnSlope = followSunOnSlope(sun, groundHere.slope);
const overlay = followOverlay(port, requests, sun);
const search = new Search(port);
const recent = { places: search.recentPlaces, read: () => search.readKept() };
const regions = port.keptTiles && new Regions(port.keptTiles, port.trail.steps, recent);
const isInFront = signal(document.visibilityState === 'visible');
const location = new MyLocation(port, { isMapOpen: isMapOpen(port.trail), isInFront }, jumpTo);
document.addEventListener('visibilitychange', () => {
  isInFront.value = document.visibilityState === 'visible';
  // It can be another day by then.
  lookAgain();
});
render(
  <App
    port={port}
    groundHere={groundHere}
    sun={sun}
    sunOnSlope={sunOnSlope}
    overlay={overlay}
    search={search}
    location={location}
    maps={followMaps(port)}
    regions={regions}
  />,
  document.body,
);
