import { Card } from "../../components/ui";

interface BacktestRow {
  rule: string;
  dense: [number, number, number];
  moderate: [number, number, number];
  highlight?: boolean;
}

/** From analysis/fog_backtest.py: 328 school-run mornings (05:00-08:59 IST) at six airports, Dec 2025 to Jan 2026. */
const BACKTEST: BacktestRow[] = [
  {
    rule: "RaahRakshak by 5 AM, before any attendant report: the 5 AM forecast plus the airport's latest reading, flagged MODERATE or HIGH",
    dense: [71, 11, 41],
    moderate: [80, 37, 32],
    highlight: true,
  },
  { rule: "Forecast alone: ECMWF run published by 5 AM, under 1 km", dense: [52, 30, 36], moderate: [59, 58, 29] },
  { rule: "Forecast alone: run published around 6 PM the evening before", dense: [49, 33, 32], moderate: [56, 61, 25] },
  { rule: "UK Met Office day-ahead run, under 1 km", dense: [37, 45, 23], moderate: [44, 73, 16] },
  { rule: "GFS, even its freshest run, under 1 km", dense: [0, 82, 0], moderate: [0, 117, 0] },
  { rule: "Fog reported at the airport the morning before", dense: [42, 40, 37], moderate: [71, 46, 40] },
  { rule: "5 AM forecast, or fog the morning before", dense: [64, 18, 63], moderate: [91, 26, 58] },
  { rule: "Upper bound: the freshest run, which arrives too late to use", dense: [61, 21, 50], moderate: [73, 44, 38] },
];

const RULES: [string, string][] = [
  ["Forecast visibility (ECMWF IFS 9 km, fetched in the last 60 min)", "Under 1 km +70; 1 to 3 km +40; 3 to 5 km +15"],
  ["Nearest airport within 25 km (report under 60 min old)", "Under 200 m +40; 200 to 499 m +25; 500 to 999 m +10"],
  ["Dense fog report (0-15 / 16-60 / 61-120 min old)", "+60 / +45 / +25"],
  ["Poor visibility report", "+40 / +30 / +15"],
  ["Light fog report", "+15 / +10 / +5"],
  ["Clear report", "-20 / -10 / 0"],
];

export function EvidencePage() {
  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <div>
        <h1 className="text-2xl font-bold">Why a forecast alone is not enough</h1>
        <p className="mt-1 text-ink-soft">
          We scored the forecast a school would really have had at 5 AM against what six North Indian airports reported during the
          school run, on 328 winter mornings. The first row is RaahRakshak before any attendant report; the others are single
          signals, the way schools use them today.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Card>
          <p className="text-3xl font-bold tabular-nums">82</p>
          <p className="text-sm text-ink-soft">mornings with dense fog (under 200 m) between 05:00 and 09:00, out of 328</p>
        </Card>
        <Card>
          <p className="text-3xl font-bold tabular-nums">52</p>
          <p className="text-sm text-ink-soft">of them caught by the 5 AM forecast alone; about 2 in 5 of its high alerts were false</p>
        </Card>
        <Card>
          <p className="text-3xl font-bold tabular-nums">71</p>
          <p className="text-sm text-ink-soft">
            flagged by RaahRakshak by 5 AM once the airport's reading is added; attendant reports are for the other 11
          </p>
        </Card>
      </div>

      <Card>
        <h2 className="font-semibold">Backtest: Delhi, Lucknow, Amritsar, Varanasi, Patna and Jaipur, Dec 2025 to Jan 2026</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs text-ink-soft">
              <tr className="border-b border-line">
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Rule
                </th>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Dense fog, 82 mornings: caught / missed / false alarms
                </th>
                <th scope="col" className="py-2 font-semibold">
                  Under 500 m, 117 mornings: caught / missed / false alarms
                </th>
              </tr>
            </thead>
            <tbody>
              {BACKTEST.map((row) => (
                <tr key={row.rule} className={row.highlight ? "border-b border-line bg-mist font-semibold" : "border-b border-line"}>
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {row.rule}
                  </th>
                  <td className="py-2 pr-3 tabular-nums">{row.dense.join(" / ")}</td>
                  <td className="py-2 tabular-nums">{row.moderate.join(" / ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-ink-soft">
          Truth: the lowest visibility each airport reported (METAR, Iowa Environmental Mesonet archive). Forecasts: only the runs that
          had been published by that hour, from Open-Meteo's archives, so there is no hindsight. Airports are a proxy for school
          routes. The RaahRakshak row adds the airport's latest reading from before 05:00, scored with rules v2; it comes from the same
          airport as the truth, so it is optimistic for routes up to 25 km away. Attendant reports cannot be backtested, because no
          archive records what bus staff saw. GFS caught nothing, which is why RaahRakshak asks for the ECMWF model by name. Code:
          analysis/fog_backtest.py.
        </p>
      </Card>

      <Card>
        <h2 className="font-semibold">One of the misses: Thursday 18 December 2026, Lucknow</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li>The ECMWF forecast available that morning said 5.4 km for the school run; the evening run had said 4.7 km.</li>
          <li>Lucknow airport reported 50 m from 04:00 to 06:00 IST, and stayed under 300 m until 08:30.</li>
          <li>
            On RaahRakshak's replay of that morning, the airport reading alone makes every stretch MODERATE at 05:30. One dense-fog tap
            from Bus 1's attendant at the canal bridge turns that shared stretch HIGH for both routes, before Bus 2 leaves.
          </li>
        </ul>
        <p className="mt-2 text-sm font-semibold">The first bus is how you catch the fog the forecast misses.</p>
      </Card>

      <Card>
        <h2 className="font-semibold">Risk rules v2</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Each stretch starts at 0; the parts below are added and the total is kept between 0 and 100. HIGH from 60, MODERATE from 30.
          With no fresh forecast, airport reading or report, the stretch is UNKNOWN, never a silent LOW.
        </p>
        <table className="mt-3 w-full text-left text-sm">
          <tbody>
            {RULES.map(([input, points]) => (
              <tr key={input} className="border-b border-line last:border-0">
                <th scope="row" className="py-2 pr-3 font-normal">
                  {input}
                </th>
                <td className="py-2 tabular-nums">{points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card>
        <h2 className="font-semibold">Limits</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li>Decision support only. The transport in-charge decides; RaahRakshak never says a road is safe.</li>
          <li>Fog is patchy: an airport up to 25 km away and a 9 km forecast grid can both miss a stretch, which is why reports count most.</li>
          <li>Reports are what a person saw at one moment; they lose weight with age and stop counting after two hours.</li>
          <li>Winter Demo School is fictional. Its routes run on real roads near Lucknow airport; replay reports are simulated.</li>
          <li>No live bus tracking, no child data, no automatic decisions.</li>
        </ul>
      </Card>
    </main>
  );
}
