// The page is hidden, as the browser hides a tab in the background.
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
