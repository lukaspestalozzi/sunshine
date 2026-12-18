package sunshine.harness.cases

import sunshine.harness.cases.kinds.coordinateSearchKind
import sunshine.harness.cases.kinds.coordinateTextKind
import sunshine.harness.cases.kinds.dayStepsKind
import sunshine.harness.cases.kinds.distanceKind
import sunshine.harness.cases.kinds.elevationKind
import sunshine.harness.cases.kinds.heightBoundKind
import sunshine.harness.cases.kinds.horizonKind
import sunshine.harness.cases.kinds.lv95ToWgs84Kind
import sunshine.harness.cases.kinds.mapScaleKind
import sunshine.harness.cases.kinds.overlayKind
import sunshine.harness.cases.kinds.pointStateKind
import sunshine.harness.cases.kinds.sunEventsKind
import sunshine.harness.cases.kinds.sunPeriodsKind
import sunshine.harness.cases.kinds.sunPositionKind
import sunshine.harness.cases.kinds.terrariumDecodeKind
import sunshine.harness.cases.kinds.wgs84ToLv95Kind

/** The computation of one kind: the case's input and terrain in, the app's result out (`kinds/`). */
typealias KindCalc<I, R> = (I, CaseEnv) -> R

/**
 * The one table from each kind of `spec/cases/README.md` section 3 to the app's calculation that
 * computes it (design D6.1, QA-4). Each entry is, by default, the adapter of its kind under
 * `kinds/`, which calls the functions of `sunshine.core` (D4.1 to D4.4) and adapts the case's input
 * and the app's output; packages 14 to 16 and 19 own those files. The table is a constructor
 * argument, so that the harness proof (GEN-13 point 2) can run the case runner with a wrong
 * calculation and see the case fail. Trust-critical (QA-8).
 */
class Calc(
    val sunPosition: KindCalc<SunPositionInput, SunPositionResult> = ::sunPositionKind,
    val sunEvents: KindCalc<SunEventsInput, SunEventsResult> = ::sunEventsKind,
    val daySteps: KindCalc<DayStepsInput, DayStepsResult> = ::dayStepsKind,
    val sunPeriods: KindCalc<SunPeriodsInput, SunPeriodsResult> = ::sunPeriodsKind,
    val terrariumDecode: KindCalc<TerrariumDecodeInput, TerrariumDecodeResult> = ::terrariumDecodeKind,
    val elevation: KindCalc<ElevationInput, ElevationResult> = ::elevationKind,
    val horizon: KindCalc<HorizonInput, HorizonResult> = ::horizonKind,
    val heightBound: KindCalc<HeightBoundInput, HeightBoundResult> = ::heightBoundKind,
    val pointState: KindCalc<PointStateInput, PointStateResult> = ::pointStateKind,
    val overlay: KindCalc<OverlayInput, OverlayResult> = ::overlayKind,
    val mapScale: KindCalc<MapScaleInput, MapScaleResult> = ::mapScaleKind,
    val wgs84ToLv95: KindCalc<Wgs84ToLv95Input, Wgs84ToLv95Result> = ::wgs84ToLv95Kind,
    val lv95ToWgs84: KindCalc<Lv95ToWgs84Input, Lv95ToWgs84Result> = ::lv95ToWgs84Kind,
    val coordinateText: KindCalc<CoordinateTextInput, CoordinateTextResult> = ::coordinateTextKind,
    val coordinateSearch: KindCalc<CoordinateSearchInput, CoordinateSearchResult> = ::coordinateSearchKind,
    val distance: KindCalc<DistanceInput, DistanceResult> = ::distanceKind
) {
    /** Computes the case's input with its kind's entry; the result is the kind's result type. */
    fun compute(input: KindInput, env: CaseEnv): Any = when (input) {
        is SunPositionInput -> sunPosition(input, env)
        is SunEventsInput -> sunEvents(input, env)
        is DayStepsInput -> daySteps(input, env)
        is SunPeriodsInput -> sunPeriods(input, env)
        is TerrariumDecodeInput -> terrariumDecode(input, env)
        is ElevationInput -> elevation(input, env)
        is HorizonInput -> horizon(input, env)
        is HeightBoundInput -> heightBound(input, env)
        is PointStateInput -> pointState(input, env)
        is OverlayInput -> overlay(input, env)
        is MapScaleInput -> mapScale(input, env)
        is Wgs84ToLv95Input -> wgs84ToLv95(input, env)
        is Lv95ToWgs84Input -> lv95ToWgs84(input, env)
        is CoordinateTextInput -> coordinateText(input, env)
        is CoordinateSearchInput -> coordinateSearch(input, env)
        is DistanceInput -> distance(input, env)
    }
}

/** A kind whose adapter has no calculation yet: its cases fail with this sentence, never skipped (design D6.1, QA-3). */
class NoCalculation(kind: Kind) : RuntimeException("no calculation for kind ${kind.id}")
