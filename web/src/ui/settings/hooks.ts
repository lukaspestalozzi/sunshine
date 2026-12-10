/**
 * Small state of the Settings page that lives with the page: its scroll position across a sub-page
 * (SET-2, UI-6) and the location access that SET-8's note follows (LOC-7).
 */
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GeoPermission } from '../../ports/geolocation';
import { useApp } from '../context';

/**
 * SET-2: the page keeps its scroll position while a sub-page hides it. A hidden page has no box,
 * and browsers may forget the offset of a scroller that had none, so the last offset is kept here
 * and given back when the page is shown again (as far as the new size allows, UI-6).
 */
export function useKeptScroll(hidden: boolean): RefObject<HTMLDivElement | null> {
  const marker = useRef<HTMLDivElement>(null);
  const offset = useRef(0);

  useLayoutEffect(() => {
    const scroller = marker.current?.closest('.page-scroll');
    if (!(scroller instanceof HTMLElement)) return;
    const onScroll = () => {
      // A hidden scroller reports 0: that is not the user's offset.
      if (scroller.isConnected && scroller.offsetParent !== null) offset.current = scroller.scrollTop;
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, []);

  useLayoutEffect(() => {
    const scroller = marker.current?.closest('.page-scroll');
    if (hidden || !(scroller instanceof HTMLElement)) return;
    if (scroller.scrollTop !== offset.current) scroller.scrollTop = offset.current;
  }, [hidden]);

  return marker;
}

/**
 * SET-8, LOC-7: whether location access is allowed, read when the page is shown, when the website
 * becomes visible again and whenever the browser reports a change. `null` until first read.
 */
export function useLocationAccess(hidden: boolean): GeoPermission | null {
  const { ports, visible } = useApp();
  const [access, setAccess] = useState<GeoPermission | null>(null);
  const isVisible = visible.value;

  useEffect(() => {
    if (hidden || !isVisible) return;
    let current = true;
    void ports.work.track('settings: location access', ports.geolocation.permission()).then((state) => {
      if (current) setAccess(state);
    });
    return () => {
      current = false;
    };
  }, [hidden, isVisible, ports]);

  useEffect(() => ports.geolocation.onPermissionChange(setAccess), [ports]);

  return access;
}

/** SET-8's note: while `My location` is selected and access is not allowed (where the browser can tell). */
export function accessIsOff(access: GeoPermission | null): boolean {
  return access === 'prompt' || access === 'denied';
}
