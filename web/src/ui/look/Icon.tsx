// An icon of Material Symbols Rounded (LOOK-2; D4.11, D1). The symbols in use (`icons.ts`) are bundled as
// their SVG files, read as raw text at build time and drawn inline in the text colour (Ink unless the
// element says otherwise). An icon is decoration of the control that holds it: it is hidden from
// assistive technology, and the control carries the name (LOOK-5). Under the hook's switch it carries the
// readable states `symbol` and `symbol-set` of 10.3 (4.6 item 13, D9 gap 10).

import outlinedArrowBack from '@material-symbols/svg-500/rounded/arrow_back.svg?raw';
import filledArrowBack from '@material-symbols/svg-500/rounded/arrow_back-fill.svg?raw';
import outlinedBedtime from '@material-symbols/svg-500/rounded/bedtime.svg?raw';
import filledBedtime from '@material-symbols/svg-500/rounded/bedtime-fill.svg?raw';
import outlinedCalendarMonth from '@material-symbols/svg-500/rounded/calendar_month.svg?raw';
import filledCalendarMonth from '@material-symbols/svg-500/rounded/calendar_month-fill.svg?raw';
import outlinedCalendarToday from '@material-symbols/svg-500/rounded/calendar_today.svg?raw';
import filledCalendarToday from '@material-symbols/svg-500/rounded/calendar_today-fill.svg?raw';
import outlinedCheck from '@material-symbols/svg-500/rounded/check.svg?raw';
import filledCheck from '@material-symbols/svg-500/rounded/check-fill.svg?raw';
import outlinedChevronLeft from '@material-symbols/svg-500/rounded/chevron_left.svg?raw';
import filledChevronLeft from '@material-symbols/svg-500/rounded/chevron_left-fill.svg?raw';
import outlinedChevronRight from '@material-symbols/svg-500/rounded/chevron_right.svg?raw';
import filledChevronRight from '@material-symbols/svg-500/rounded/chevron_right-fill.svg?raw';
import outlinedClose from '@material-symbols/svg-500/rounded/close.svg?raw';
import filledClose from '@material-symbols/svg-500/rounded/close-fill.svg?raw';
import outlinedCloudOff from '@material-symbols/svg-500/rounded/cloud_off.svg?raw';
import filledCloudOff from '@material-symbols/svg-500/rounded/cloud_off-fill.svg?raw';
import outlinedDelete from '@material-symbols/svg-500/rounded/delete.svg?raw';
import filledDelete from '@material-symbols/svg-500/rounded/delete-fill.svg?raw';
import outlinedError from '@material-symbols/svg-500/rounded/error.svg?raw';
import filledError from '@material-symbols/svg-500/rounded/error-fill.svg?raw';
import outlinedHistory from '@material-symbols/svg-500/rounded/history.svg?raw';
import filledHistory from '@material-symbols/svg-500/rounded/history-fill.svg?raw';
import outlinedHourglassEmpty from '@material-symbols/svg-500/rounded/hourglass_empty.svg?raw';
import filledHourglassEmpty from '@material-symbols/svg-500/rounded/hourglass_empty-fill.svg?raw';
import outlinedHourglassTop from '@material-symbols/svg-500/rounded/hourglass_top.svg?raw';
import filledHourglassTop from '@material-symbols/svg-500/rounded/hourglass_top-fill.svg?raw';
import outlinedInfo from '@material-symbols/svg-500/rounded/info.svg?raw';
import filledInfo from '@material-symbols/svg-500/rounded/info-fill.svg?raw';
import outlinedKeyboardArrowDown from '@material-symbols/svg-500/rounded/keyboard_arrow_down.svg?raw';
import filledKeyboardArrowDown from '@material-symbols/svg-500/rounded/keyboard_arrow_down-fill.svg?raw';
import outlinedKeyboardArrowUp from '@material-symbols/svg-500/rounded/keyboard_arrow_up.svg?raw';
import filledKeyboardArrowUp from '@material-symbols/svg-500/rounded/keyboard_arrow_up-fill.svg?raw';
import outlinedLandscape from '@material-symbols/svg-500/rounded/landscape.svg?raw';
import filledLandscape from '@material-symbols/svg-500/rounded/landscape-fill.svg?raw';
import outlinedLayers from '@material-symbols/svg-500/rounded/layers.svg?raw';
import filledLayers from '@material-symbols/svg-500/rounded/layers-fill.svg?raw';
import outlinedLightMode from '@material-symbols/svg-500/rounded/light_mode.svg?raw';
import filledLightMode from '@material-symbols/svg-500/rounded/light_mode-fill.svg?raw';
import outlinedLocationOn from '@material-symbols/svg-500/rounded/location_on.svg?raw';
import filledLocationOn from '@material-symbols/svg-500/rounded/location_on-fill.svg?raw';
import outlinedLocationSearching from '@material-symbols/svg-500/rounded/location_searching.svg?raw';
import filledLocationSearching from '@material-symbols/svg-500/rounded/location_searching-fill.svg?raw';
import outlinedMyLocation from '@material-symbols/svg-500/rounded/my_location.svg?raw';
import filledMyLocation from '@material-symbols/svg-500/rounded/my_location-fill.svg?raw';
import outlinedNavigation from '@material-symbols/svg-500/rounded/navigation.svg?raw';
import filledNavigation from '@material-symbols/svg-500/rounded/navigation-fill.svg?raw';
import outlinedOpenInNew from '@material-symbols/svg-500/rounded/open_in_new.svg?raw';
import filledOpenInNew from '@material-symbols/svg-500/rounded/open_in_new-fill.svg?raw';
import outlinedRefresh from '@material-symbols/svg-500/rounded/refresh.svg?raw';
import filledRefresh from '@material-symbols/svg-500/rounded/refresh-fill.svg?raw';
import outlinedSchedule from '@material-symbols/svg-500/rounded/schedule.svg?raw';
import filledSchedule from '@material-symbols/svg-500/rounded/schedule-fill.svg?raw';
import outlinedSearch from '@material-symbols/svg-500/rounded/search.svg?raw';
import filledSearch from '@material-symbols/svg-500/rounded/search-fill.svg?raw';
import outlinedSettings from '@material-symbols/svg-500/rounded/settings.svg?raw';
import filledSettings from '@material-symbols/svg-500/rounded/settings-fill.svg?raw';
import outlinedSunny from '@material-symbols/svg-500/rounded/sunny.svg?raw';
import filledSunny from '@material-symbols/svg-500/rounded/sunny-fill.svg?raw';
import outlinedToday from '@material-symbols/svg-500/rounded/today.svg?raw';
import filledToday from '@material-symbols/svg-500/rounded/today-fill.svg?raw';
import outlinedWarning from '@material-symbols/svg-500/rounded/warning.svg?raw';
import filledWarning from '@material-symbols/svg-500/rounded/warning-fill.svg?raw';
import outlinedWbTwilight from '@material-symbols/svg-500/rounded/wb_twilight.svg?raw';
import filledWbTwilight from '@material-symbols/svg-500/rounded/wb_twilight-fill.svg?raw';
import type { JSX } from 'preact';
import { testStates } from './context.ts';
import { type IconName, SYMBOL_SET, type SymbolShape, symbolShape } from './icons.ts';

export type { IconName } from './icons.ts';

const OUTLINED: Readonly<Record<IconName, string>> = {
  arrow_back: outlinedArrowBack,
  bedtime: outlinedBedtime,
  calendar_month: outlinedCalendarMonth,
  calendar_today: outlinedCalendarToday,
  check: outlinedCheck,
  chevron_left: outlinedChevronLeft,
  chevron_right: outlinedChevronRight,
  close: outlinedClose,
  cloud_off: outlinedCloudOff,
  delete: outlinedDelete,
  error: outlinedError,
  history: outlinedHistory,
  hourglass_empty: outlinedHourglassEmpty,
  hourglass_top: outlinedHourglassTop,
  info: outlinedInfo,
  keyboard_arrow_down: outlinedKeyboardArrowDown,
  keyboard_arrow_up: outlinedKeyboardArrowUp,
  landscape: outlinedLandscape,
  layers: outlinedLayers,
  light_mode: outlinedLightMode,
  location_on: outlinedLocationOn,
  location_searching: outlinedLocationSearching,
  my_location: outlinedMyLocation,
  navigation: outlinedNavigation,
  open_in_new: outlinedOpenInNew,
  refresh: outlinedRefresh,
  schedule: outlinedSchedule,
  search: outlinedSearch,
  settings: outlinedSettings,
  sunny: outlinedSunny,
  today: outlinedToday,
  warning: outlinedWarning,
  wb_twilight: outlinedWbTwilight,
};

const FILLED: Readonly<Record<IconName, string>> = {
  arrow_back: filledArrowBack,
  bedtime: filledBedtime,
  calendar_month: filledCalendarMonth,
  calendar_today: filledCalendarToday,
  check: filledCheck,
  chevron_left: filledChevronLeft,
  chevron_right: filledChevronRight,
  close: filledClose,
  cloud_off: filledCloudOff,
  delete: filledDelete,
  error: filledError,
  history: filledHistory,
  hourglass_empty: filledHourglassEmpty,
  hourglass_top: filledHourglassTop,
  info: filledInfo,
  keyboard_arrow_down: filledKeyboardArrowDown,
  keyboard_arrow_up: filledKeyboardArrowUp,
  landscape: filledLandscape,
  layers: filledLayers,
  light_mode: filledLightMode,
  location_on: filledLocationOn,
  location_searching: filledLocationSearching,
  my_location: filledMyLocation,
  navigation: filledNavigation,
  open_in_new: filledOpenInNew,
  refresh: filledRefresh,
  schedule: filledSchedule,
  search: filledSearch,
  settings: filledSettings,
  sunny: filledSunny,
  today: filledToday,
  warning: filledWarning,
  wb_twilight: filledWbTwilight,
};

const shapes = new Map<string, SymbolShape>();
function shapeOf(name: IconName, filled: boolean): SymbolShape {
  const key = filled ? `${name}-fill` : name;
  let shape = shapes.get(key);
  if (shape === undefined) {
    shape = symbolShape((filled ? FILLED : OUTLINED)[name]);
    shapes.set(key, shape);
  }
  return shape;
}

/** `size` in pt; default 24 pt, in rem so that the icon follows the text size (SITE-6). */
export function Icon(props: { name: IconName; filled?: boolean; size?: number }): JSX.Element {
  const { viewBox, paths } = shapeOf(props.name, props.filled === true);
  const size = `${(props.size ?? 24) / 16}rem`;
  return (
    <svg
      class="icon"
      viewBox={viewBox}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      fill="currentcolor"
      aria-hidden="true"
      focusable="false"
      {...testStates({ symbol: props.name, 'symbol-set': SYMBOL_SET })}
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
