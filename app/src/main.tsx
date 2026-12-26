import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './ui/look.css';
import './ui/app.css';
import { render } from 'preact';
import { connect } from './platform/connect';
import { App } from './ui/App';
import { measurePauses } from './ui/pause';

measurePauses();
render(<App port={connect()} />, document.body);
