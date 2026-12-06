import { useEffect, useState } from "react";
import { useRPC2Call } from "@/contexts/RPC2Context";
import {
  fetchPingRecords,
  PING_RECORDS_AUTO_REFRESH_MS,
  type PingRecord,
  type PingTaskInfo,
} from "@/lib/pingRecords";

export interface PingHistoryPoint {
  time: string;
  endTime: string;
  latency: number | null;
  loss: number | null;
  total: number;
  lost: number;
}

export interface PingTaskSeries {
  id: number;
  name: string;
  avgLatency: number | null;
  latestLatency: number | null;
  avgLoss: number;
  volatility: number;
  history: PingHistoryPoint[];
}

export interface PingStats {
  avgLatency: number;
  avgLoss: number;
  avgVolatility: number;
  history: PingHistoryPoint[];
  tasks: PingTaskSeries[];
  hasData: boolean;
  isLoaded: boolean;
  isLoading: boolean;
}

const HISTORY_BUCKET_COUNT = 28;

function createEmptyStats({
  isLoaded = false,
  isLoading = false,
}: { isLoaded?: boolean; isLoading?: boolean } = {}): PingStats {
  return {
    avgLatency: 0,
    avgLoss: 0,
    avgVolatility: 0,
    history: [],
    tasks: [],
    hasData: false,
    isLoaded,
    isLoading,
  };
}

type EnrichedPingRecord = PingRecord & {
  timestamp: number;
  count?: number;
  loss?: number | null;
};

function resolveSampleCounts(record: EnrichedPingRecord) {
  const total =
    typeof record.count === "number" && Number.isFinite(record.count) && record.count > 0
      ? Math.max(1, Math.round(record.count))
      : 1;
  const reportedLoss = record.loss;
  const lost =
    typeof reportedLoss === "number" && Number.isFinite(reportedLoss)
      ? Math.min(total, Math.max(0, Math.round((reportedLoss / 100) * total)))
      : record.value < 0
        ? total
        : 0;
  return { total, lost, valid: total - lost };
}

function buildPingHistoryFromSorted(
  sortedRecords: EnrichedPingRecord[],
  rangeStart?: number,
  rangeEnd?: number
): PingHistoryPoint[] {
  if (sortedRecords.length === 0) {
    return [];
  }

  const firstTime = rangeStart ?? sortedRecords[0].timestamp;
  const lastTime = rangeEnd ?? sortedRecords[sortedRecords.length - 1].timestamp;
  const bucketCount = HISTORY_BUCKET_COUNT;
  const span = Math.max(bucketCount, lastTime - firstTime);
  const bucketSize = span / bucketCount;

  // Single linear pass into buckets instead of O(28 * N) filtering
  const buckets: EnrichedPingRecord[][] = Array.from({ length: bucketCount }, () => []);
  for (const record of sortedRecords) {
    if (record.timestamp < firstTime) continue;
    const rawIdx = Math.floor((record.timestamp - firstTime) / bucketSize);
    const idx = Math.min(bucketCount - 1, Math.max(0, rawIdx));
    buckets[idx].push(record);
  }

  return buckets.map((bucketRecords, index) => {
    const startTime = firstTime + bucketSize * index;
    const endTime = index === bucketCount - 1 ? lastTime : startTime + bucketSize;

    let totalSamples = 0;
    let lostSamples = 0;
    let weightedLatencySum = 0;
    let validSamples = 0;

    for (const rec of bucketRecords) {
      const { total, lost, valid } = resolveSampleCounts(rec);
      totalSamples += total;
      lostSamples += lost;
      if (rec.value >= 0 && valid > 0) {
        weightedLatencySum += rec.value * valid;
        validSamples += valid;
      }
    }

    const latency = validSamples > 0 ? weightedLatencySum / validSamples : null;
    const loss = totalSamples > 0 ? (lostSamples / totalSamples) * 100 : null;

    return {
      time: new Date(startTime).toISOString(),
      endTime: new Date(endTime).toISOString(),
      latency,
      loss,
      total: totalSamples,
      lost: lostSamples,
    };
  });
}

function computeSeriesSummary(
  task: PingTaskInfo,
  taskRecords: EnrichedPingRecord[],
  globalStart: number,
  globalEnd: number
): PingTaskSeries {
  const history = buildPingHistoryFromSorted(taskRecords, globalStart, globalEnd);

  let totalSamples = 0;
  let lostSamples = 0;
  let latencySum = 0;
  let validSamples = 0;
  let latestLatency: number | null = null;

  for (const rec of taskRecords) {
    const { total, lost, valid } = resolveSampleCounts(rec);
    totalSamples += total;
    lostSamples += lost;
    if (rec.value >= 0 && valid > 0) {
      latencySum += rec.value * valid;
      validSamples += valid;
      latestLatency = rec.value;
    }
  }

  const taskReportedLatency =
    task.avg ?? task.latest ?? task.value ?? task.p50 ?? undefined;
  const avgLatency =
    typeof taskReportedLatency === "number" &&
    Number.isFinite(taskReportedLatency) &&
    taskReportedLatency >= 0
      ? taskReportedLatency
      : validSamples > 0
        ? latencySum / validSamples
        : null;

  const avgLoss =
    typeof task.loss === "number" && Number.isFinite(task.loss) && task.loss >= 0
      ? task.loss
      : totalSamples > 0
        ? (lostSamples / totalSamples) * 100
        : 0;

  const volatility =
    typeof task.p99_p50_ratio === "number" &&
    Number.isFinite(task.p99_p50_ratio) &&
    task.p99_p50_ratio > 0
      ? task.p99_p50_ratio
      : 0;

  return {
    id: task.id,
    name: task.name || `#${task.id}`,
    avgLatency,
    latestLatency,
    avgLoss,
    volatility,
    history,
  };
}

export function usePingStats(
  uuid: string,
  hours: number = 24,
  enabled: boolean = true
): PingStats {
  const { call } = useRPC2Call();
  const [stats, setStats] = useState<PingStats>(() => createEmptyStats());

  useEffect(() => {
    if (!enabled) {
      return;
    }

    if (!uuid.trim()) {
      setStats(createEmptyStats({ isLoaded: true }));
      return;
    }

    let active = true;
    let hasReceivedResponse = false;

    const fetchStats = async (forceRefresh = false) => {
      try {
        if (!hasReceivedResponse) {
          setStats((previous) => ({ ...previous, isLoading: true }));
        }

        const result = await fetchPingRecords(call, uuid, hours, { forceRefresh });
        if (!active) return;

        hasReceivedResponse = true;
        const records = (result?.records || []) as EnrichedPingRecord[];
        const tasks = result?.tasks || [];

        if (records.length === 0 || tasks.length === 0) {
          setStats(createEmptyStats({ isLoaded: true }));
          return;
        }

        const sortedRecords = records
          .map((record) => ({
            ...record,
            timestamp: new Date(record.time).getTime(),
          }))
          .filter((record) => Number.isFinite(record.timestamp))
          .sort((left, right) => left.timestamp - right.timestamp);

        if (sortedRecords.length === 0) {
          setStats(createEmptyStats({ isLoaded: true }));
          return;
        }

        const globalStart = sortedRecords[0].timestamp;
        const globalEnd = sortedRecords[sortedRecords.length - 1].timestamp;

        const recordsByTask = new Map<number, EnrichedPingRecord[]>();
        for (const rec of sortedRecords) {
          const list = recordsByTask.get(rec.task_id);
          if (list) list.push(rec);
          else recordsByTask.set(rec.task_id, [rec]);
        }

        const taskSeries: PingTaskSeries[] = tasks
          .filter((t) => (recordsByTask.get(t.id)?.length ?? 0) > 0)
          .map((task) =>
            computeSeriesSummary(
              task,
              recordsByTask.get(task.id) || [],
              globalStart,
              globalEnd
            )
          );

        const history = buildPingHistoryFromSorted(sortedRecords, globalStart, globalEnd);

        const validTaskLatencies = taskSeries
          .map((s) => s.avgLatency)
          .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
        const avgLatency =
          validTaskLatencies.length > 0
            ? validTaskLatencies.reduce((a, b) => a + b, 0) / validTaskLatencies.length
            : 0;

        const avgLoss =
          taskSeries.length > 0
            ? taskSeries.reduce((sum, s) => sum + s.avgLoss, 0) / taskSeries.length
            : 0;

        const validVolatilities = taskSeries
          .map((s) => s.volatility)
          .filter((v) => v > 0);
        const avgVolatility =
          validVolatilities.length > 0
            ? validVolatilities.reduce((a, b) => a + b, 0) / validVolatilities.length
            : 0;

        setStats({
          avgLatency,
          avgLoss,
          avgVolatility,
          history,
          tasks: taskSeries,
          hasData: true,
          isLoaded: true,
          isLoading: false,
        });
      } catch {
        if (!active) return;
        if (!hasReceivedResponse) {
          setStats(createEmptyStats({ isLoaded: true }));
        }
      }
    };

    void fetchStats();
    const refreshTimer = window.setInterval(() => {
      void fetchStats(true);
    }, PING_RECORDS_AUTO_REFRESH_MS);

    return () => {
      active = false;
      window.clearInterval(refreshTimer);
    };
  }, [uuid, hours, enabled, call]);

  return stats;
}
