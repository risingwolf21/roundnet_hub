import { format } from 'date-fns';

type TrendPoint = { attending_count: number | null; startingDateTime: string };

const WIDTH = 240;
const HEIGHT = 48;
/** Free space above and below the line, in people, so that it does not touch the edges. */
const PADDING = 2;

/** A small line chart of how many people came to each training; dashed lines mark the most and the fewest. */
export const AttendanceSparkline = ({ events }: { events: TrendPoint[] }) => {
  if (events.length < 2) return null;

  const counts = events.map((event) => event.attending_count ?? 0);
  const fewest = Math.min(...counts);
  const most = Math.max(...counts);
  const lowest = fewest - PADDING;
  const range = most + PADDING - lowest;

  const toX = (index: number) => (index / (counts.length - 1)) * WIDTH;
  const toY = (count: number) => HEIGHT - ((count - lowest) / range) * HEIGHT;

  const linePoints = counts.map((count, index) => `${toX(index)},${toY(count)}`).join(' ');
  const areaPoints = `0,${HEIGHT} ${linePoints} ${WIDTH},${HEIGHT}`;
  const isUp = counts[counts.length - 1] >= counts[0];
  const color = isUp ? '#22c55e' : '#ef4444';
  const marks = fewest === most ? [] : [most, fewest];

  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full h-12" preserveAspectRatio="none">
          <defs>
            <linearGradient id="att-spark-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.25" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {marks.map((count) => (
            <line
              key={count}
              x1="0"
              y1={toY(count)}
              x2={WIDTH}
              y2={toY(count)}
              stroke={color}
              strokeOpacity="0.35"
              strokeWidth="1"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <polygon points={areaPoints} fill="url(#att-spark-fill)" />
          <polyline
            points={linePoints}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {marks.map((count) => (
          <span
            key={count}
            className="absolute right-0 text-[9px] leading-none text-muted-foreground"
            style={{ top: `${(toY(count) / HEIGHT) * 100}%`, transform: 'translateY(-100%)' }}
          >
            {count}
          </span>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
        <span>{shortDate(events[0])}</span>
        <span>{shortDate(events[events.length - 1])}</span>
      </div>
    </div>
  );
};

const shortDate = (event: TrendPoint) => format(new Date(event.startingDateTime), 'dd.MM.');
