import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './ui/look.css';
import './ui/app.css';
import { render } from 'preact';
import { connect } from './platform/connect';
import { App } from './ui/App';
import { measurePauses } from './ui/pause';

const variant = /diag=(\w+)/.exec(document.cookie)?.[1] ?? '';
const show = () => {
  measurePauses();
  render(<App port={connect()} />, document.body);
};
if (variant === '') show();
else addEventListener('load', () => (variant === 'load' ? show() : setTimeout(show, Number(variant))));
