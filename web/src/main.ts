/**
 * The website's entry: the ports of this build (`#ports`: the browser's in production, the
 * simulated world in the e2e build), then a launch.
 */
import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import '@fontsource/atkinson-hyperlegible-mono/400.css';
import './ui/styles.css';
import { createPorts } from '#ports';
import { startApp } from './app/start';

const root = document.getElementById('app');
if (root === null) throw new Error('index.html has no #app');
startApp(await createPorts(), root);
