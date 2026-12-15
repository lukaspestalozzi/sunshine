// The page's entry. It creates the platform and installs the hook; the page is empty.

import { createPlatform } from './platform/index.ts';
import { installHook } from './testhook/install.ts';

const platform = createPlatform();
installHook(platform);
