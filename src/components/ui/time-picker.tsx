import { set } from "date-fns"
import { useTranslation } from "react-i18next"

import { cn } from "@/lib/utils"


type Props = {
  id?: string;
  name?: string;
  value: Date | undefined;
  onValueChange: (date: Date | undefined) => void;
  className?: string;
  disabled?: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0")
const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)

// Two native selects instead of <input type="time">: iOS Safari ignores `step`
// on its time wheel, a native select still opens as a wheel there.
export const TimePicker = ({
  value,
  onValueChange,
  id,
  name,
  className,
  disabled
}: Props) => {
  const { t } = useTranslation()
  const hours = value?.getHours()
  const minutes = value?.getMinutes()
  // Keep an existing off-grid minute (e.g. 18:07) selectable.
  const minuteOptions = minutes === undefined || minutes % 5 === 0
    ? MINUTES
    : [...MINUTES, minutes].sort((a, b) => a - b)

  const change = (part: "hours" | "minutes", next: number) =>
    onValueChange(set(value ?? new Date(), {
      hours: hours ?? 0,
      minutes: minutes ?? 0,
      [part]: next,
      seconds: 0,
      milliseconds: 0,
    }))

  const selectClass = "h-full appearance-none bg-transparent outline-none disabled:cursor-not-allowed"

  return (
    <div
      data-slot="time-picker"
      className={cn(
        "flex h-8 w-[120px] items-center gap-0.5 rounded-lg border border-input bg-background px-2.5 text-base tabular-nums transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 md:text-sm dark:bg-input/30",
        disabled && "pointer-events-none bg-input/50 opacity-50",
        className
      )}
    >
      <select
        id={id}
        name={name}
        aria-label={t("common.hours")}
        disabled={disabled}
        value={hours ?? ""}
        onChange={(e) => change("hours", Number(e.target.value))}
        className={selectClass}
      >
        {hours === undefined && <option value="" disabled>--</option>}
        {HOURS.map((h) => <option key={h} value={h}>{pad(h)}</option>)}
      </select>
      <span aria-hidden>:</span>
      <select
        aria-label={t("common.minutes")}
        disabled={disabled}
        value={minutes ?? ""}
        onChange={(e) => change("minutes", Number(e.target.value))}
        className={cn(selectClass, "min-w-0 flex-1")}
      >
        {minutes === undefined && <option value="" disabled>--</option>}
        {minuteOptions.map((m) => <option key={m} value={m}>{pad(m)}</option>)}
      </select>
    </div>
  )
}
