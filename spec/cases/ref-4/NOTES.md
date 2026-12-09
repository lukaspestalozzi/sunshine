# ref-4

Interlaken, 2025-12-21 08:11 UTC+1: the sun's centre is just below 0° geometric elevation.

**Expected values.** B.1: elevation −0.7°, equal to the geometric elevation. Oracle: geometric
−0.725° (suncalc), −0.724° (astral); astral's model with refraction below 0° gives −0.267°, which
this specification does not use. `refraction_deg` is the apparent minus the geometric elevation;
DOM-21 makes it exactly 0 at or below 0°, so it has no tolerance. B.1 gives no azimuth for REF-4, so
none is checked.

**Catches.**

- Refraction applied below 0° (astral's model, or Sæmundsson's formula evaluated at a negative h):
  about −0.27° or −0.13°, and a non-zero `refraction_deg`.
- A refraction clamped at a negative h, like the model the reference computation used for the
  seasons of B.8 (1.02 / tan(h + 10.3 / (h + 5.11)) arcmin with h clamped at −1.9°): non-zero
  `refraction_deg`.
- A sign error that subtracts the refraction: about −1.3°.
