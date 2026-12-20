import { formatIstDateTime, formatIstTime, type ClockView } from "@raahrakshak/shared";
import { History, Radio } from "lucide-react";
import { NavLink } from "react-router";
import { NotificationBell } from "../features/notifications/NotificationBell";
import { useBoard } from "../lib/queries";
import { cn } from "./ui";

const NAV = [
  { to: "/", label: "Board" },
  { to: "/attendant", label: "Attendant" },
  { to: "/driver", label: "Driver" },
  { to: "/parent", label: "Parent" },
  { to: "/evidence", label: "Evidence" },
];

export function ClockPill({ clock }: { clock: ClockView }) {
  const replay = clock.mode === "REPLAY";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        replay ? "bg-ink text-white" : "bg-low-soft text-low",
      )}
    >
      {replay ? <History className="size-3.5" aria-hidden /> : <Radio className="size-3.5" aria-hidden />}
      {replay ? `REPLAY ${formatIstDateTime(clock.now)} IST${clock.running ? "" : ", paused"}` : `LIVE ${formatIstTime(clock.now)} IST`}
    </span>
  );
}

export function AppHeader() {
  const { data } = useBoard();
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <NavLink to="/" className="flex items-baseline gap-2">
          <span className="text-lg font-bold tracking-tight">RaahRakshak</span>
          <span lang="hi" className="text-sm text-ink-soft">
            राह रक्षक
          </span>
        </NavLink>
        {data ? (
          <span className="hidden text-sm text-ink-soft md:inline">
            {data.school.name.en}, {data.school.city.en}
            {data.school.isDemo ? <span className="ml-2 rounded bg-mist px-1.5 py-0.5 text-xs font-semibold text-ink">DEMO</span> : null}
          </span>
        ) : null}
        <nav className="flex items-center gap-1" aria-label="Main">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                cn("rounded-lg px-3 py-1.5 text-sm font-medium", isActive ? "bg-mist text-ink" : "text-ink-soft hover:bg-mist")
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {data ? <ClockPill clock={data.clock} /> : null}
          <NotificationBell />
        </div>
      </div>
    </header>
  );
}

export function ModeBanner() {
  const { data } = useBoard();
  if (!data) return null;
  const replay = data.clock.mode === "REPLAY";
  return (
    <div className={cn("border-b text-sm", replay ? "border-ink/10 bg-ink/5" : "border-low/20 bg-low-soft")}>
      <p className="mx-auto max-w-7xl px-4 py-2">
        {replay ? (
          <>
            <strong>Replay of Thursday 18 December 2026, Lucknow, 05:00 to 08:30.</strong> The forecast and airport readings are the
            real archived data; attendant reports in the replay are simulated.
          </>
        ) : (
          <>
            <strong>Live data.</strong> ECMWF forecast through Open-Meteo and Lucknow airport's latest report, fetched by AWS Lambda.
          </>
        )}{" "}
        Winter Demo School is fictional; its routes run on real roads.
      </p>
    </div>
  );
}

export function AppFooter() {
  return (
    <footer className="border-t border-line bg-white text-xs text-ink-soft">
      <div className="mx-auto flex max-w-7xl flex-wrap gap-x-4 gap-y-1 px-4 py-3">
        <span>Decision support only: the transport in-charge decides, and RaahRakshak never says a road is safe.</span>
        <span>
          Map &copy; <a className="underline" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors.
          Forecast: <a className="underline" href="https://open-meteo.com/">Open-Meteo</a> (ECMWF IFS, CC BY 4.0). Airport
          reports: <a className="underline" href="https://aviationweather.gov/">aviationweather.gov</a>.
        </span>
      </div>
    </footer>
  );
}
