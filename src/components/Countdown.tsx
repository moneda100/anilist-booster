import { useEffect, useState } from "react";
import { formatCountdownEs } from "../lib/planning";

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

interface CountdownProps {
  targetTsSeconds: number;
  prefix?: string;
  endedText?: string;
  className?: string;
  tickMs?: number;
}

export default function Countdown({
  targetTsSeconds,
  prefix = "en",
  endedText = "Ahora",
  className,
  tickMs = 1000,
}: CountdownProps) {
  const now = useNow(tickMs);
  const secondsLeft = targetTsSeconds - Math.floor(now / 1000);
  if (secondsLeft <= 0) {
    return <span className={className}>{endedText}</span>;
  }
  return (
    <span className={className}>
      {prefix ? `${prefix} ` : ""}
      {formatCountdownEs(secondsLeft)}
    </span>
  );
}
