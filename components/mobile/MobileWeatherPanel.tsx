import Image from "next/image";
import { Cloud, Droplets, Gauge, MapPin, Wind } from "lucide-react";
import { getCurrentMember } from "@/lib/current-member";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getWeatherForLocation } from "@/lib/weather/weatherapi";

function formatTemperature(value: number | null) {
  return value === null ? "--" : `${Math.round(value)}°F`;
}

function formatHumidity(value: number | null) {
  return value === null ? "--" : `${Math.round(value)}%`;
}

function formatWind(direction: string | null, speed: number | null) {
  if (!direction && speed === null) return "--";
  const roundedSpeed = speed === null ? "--" : `${Math.round(speed)} mph`;
  return direction ? `${direction} ${roundedSpeed}` : roundedSpeed;
}

async function resolveDepartmentLocationQuery(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const currentMember = await getCurrentMember(supabase);

  if (!currentMember?.departmentId) return null;

  const { data } = await supabase
    .from("departments")
    .select("city, state, latitude, longitude")
    .eq("id", currentMember.departmentId)
    .maybeSingle();

  const latitude =
    typeof data?.latitude === "number" && Number.isFinite(data.latitude)
      ? data.latitude
      : null;
  const longitude =
    typeof data?.longitude === "number" && Number.isFinite(data.longitude)
      ? data.longitude
      : null;

  if (latitude !== null && longitude !== null) {
    return `${latitude},${longitude}`;
  }

  const city = typeof data?.city === "string" ? data.city.trim() : "";
  const state = typeof data?.state === "string" ? data.state.trim() : "";
  return [city, state].filter(Boolean).join(", ") || null;
}

export default async function MobileWeatherPanel() {
  const locationQuery = await resolveDepartmentLocationQuery();
  const weather = await getWeatherForLocation(locationQuery);

  return (
    <section
      aria-label="Redline HQ current weather"
      className="mt-5 w-full overflow-hidden rounded-[20px] border border-white/12 bg-[#111111] p-4 shadow-[0_14px_30px_rgba(0,0,0,0.38)]"
    >
      <div className="flex items-center justify-between gap-3">
        <Image
          src="/branding/logos/redline-weather-logo.png"
          alt="Redline HQ Weather"
          width={180}
          height={30}
          className="h-9 w-auto max-w-[58%] object-contain object-left"
        />
        <div className="flex min-w-0 items-center gap-1.5 text-right">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-white/50" />
          <span className="truncate text-[11px] font-medium text-white/60">
            {weather.locationName}
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-[minmax(0,0.95fr)_minmax(0,1.2fr)] gap-3">
        <div className="flex min-h-[112px] flex-col justify-center rounded-[14px] bg-[#090909] px-3 py-3">
          <div className="flex items-center gap-2">
            <Cloud className="h-6 w-6 shrink-0 text-white/80" />
            <span className="text-[30px] font-bold leading-none tracking-tight text-white">
              {formatTemperature(weather.temperatureF)}
            </span>
          </div>
          <p className="mt-2 text-[12px] font-medium leading-snug text-white/65">
            {weather.conditionText}
          </p>
          <p className="mt-1 text-[11px] text-white/45">
            Feels like {formatTemperature(weather.feelsLikeF)}
          </p>
        </div>

        <div className="flex flex-col justify-center gap-3 rounded-[14px] bg-[#090909] px-3 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white/55">
              <Wind className="h-4 w-4 shrink-0" />
              <span className="text-[11px]">Wind</span>
            </div>
            <span className="text-right text-[12px] font-semibold text-white">
              {formatWind(weather.windDirection, weather.windMph)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white/55">
              <Droplets className="h-4 w-4 shrink-0" />
              <span className="text-[11px]">Humidity</span>
            </div>
            <span className="text-[12px] font-semibold text-white">
              {formatHumidity(weather.humidityPercent)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white/55">
              <Gauge className="h-4 w-4 shrink-0" />
              <span className="text-[11px]">Feels like</span>
            </div>
            <span className="text-[12px] font-semibold text-white">
              {formatTemperature(weather.feelsLikeF)}
            </span>
          </div>
        </div>
      </div>

      <p className="mt-2 text-[10px] text-white/40">
        Current conditions for your department location
        {weather.lastUpdated ? ` • Updated ${weather.lastUpdated}` : ""}
      </p>
    </section>
  );
}
