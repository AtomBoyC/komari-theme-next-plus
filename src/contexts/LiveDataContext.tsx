"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { LiveDataResponse } from "../types/LiveData";
import { useRPC2Call } from "./RPC2Context";

interface LiveDataContextType {
  live_data: LiveDataResponse | null;
  showCallout: boolean;
  onRefresh: (callback: (data: LiveDataResponse) => void) => () => void;
}

const LiveDataContext = createContext<LiveDataContextType>({
  live_data: null,
  showCallout: true,
  onRefresh: () => () => {},
});

export const LiveDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [live_data, setLiveData] = useState<LiveDataResponse | null>(null);
  // Start healthy (true) to avoid flashing a false disconnect error before the first poll completes;
  // flip to false once consecutive RPC2 failures occur.
  const [showCallout, setShowCallout] = useState(true);
  const refreshCallbacksRef = useRef<Set<(data: LiveDataResponse) => void>>(new Set());
  const prevTotalsRef = useRef<Map<string, { up: number; down: number }>>(new Map());
  const failureStreakRef = useRef(0);
  const { call } = useRPC2Call();

  const onRefresh = useCallback((callback: (data: LiveDataResponse) => void) => {
    refreshCallbacksRef.current.add(callback);
    return () => {
      refreshCallbacksRef.current.delete(callback);
    };
  }, []);

  const notifyRefreshCallbacks = useCallback((data: LiveDataResponse) => {
    refreshCallbacksRef.current.forEach((callback) => callback(data));
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let timer: number | undefined;
    let stopped = false;
    let running = false;
    const intervalMs = 2000;

    const fetchLatest = async () => {
      if (running) return;
      running = true;
      try {
        const result: Record<string, any> = await call("common:getNodesLatestStatus");
        const online: string[] = [];
        const dataMap: Record<string, any> = {};

        for (const [uuid, v] of Object.entries(result || {})) {
          const rec = (v || {}) as any;
          const nodeUuid = (rec.client as string) || uuid;
          if (rec.online) {
            online.push(nodeUuid);
          }

          const rawTotalUp = rec.net_total_out ?? rec.net_total_up ?? 0;
          const rawTotalDown = rec.net_total_in ?? rec.net_total_down ?? 0;
          const prev = prevTotalsRef.current.get(nodeUuid);
          // Guard against transient 0 frames while online so cumulative traffic never flickers to 0 B
          const totalUp = rawTotalUp > 0 ? rawTotalUp : rec.online && prev ? prev.up : 0;
          const totalDown = rawTotalDown > 0 ? rawTotalDown : rec.online && prev ? prev.down : 0;
          if (totalUp > 0 || totalDown > 0) {
            prevTotalsRef.current.set(nodeUuid, { up: totalUp, down: totalDown });
          }

          dataMap[nodeUuid] = {
            cpu: { usage: typeof rec.cpu === "number" ? rec.cpu : 0 },
            ram: { used: rec.ram ?? 0 },
            swap: { used: rec.swap ?? 0 },
            load: {
              load1: rec.load ?? 0,
              load5: rec.load5 ?? 0,
              load15: rec.load15 ?? 0,
            },
            disk: { used: rec.disk ?? 0 },
            network: {
              up: rec.net_out ?? 0,
              down: rec.net_in ?? 0,
              totalUp,
              totalDown,
            },
            connections: {
              tcp: Math.max(0, (rec.connections ?? 0) - (rec.connections_udp ?? 0)),
              udp: rec.connections_udp ?? 0,
            },
            gpu:
              rec.gpu !== undefined
                ? {
                    count: rec.gpu_count ?? 0,
                    average_usage: rec.gpu_average_usage ?? rec.gpu ?? 0,
                    detailed_info: rec.gpu_detailed_info ?? [],
                  }
                : undefined,
            uptime: rec.uptime ?? 0,
            process: rec.process ?? 0,
            message: rec.message ?? "",
            updated_at: rec.time ?? 0,
          };
        }

        const live: LiveDataResponse = {
          data: {
            online,
            data: dataMap,
          },
          status: "ok",
        };
        failureStreakRef.current = 0;
        setLiveData(live);
        setShowCallout(true);
        notifyRefreshCallbacks(live);
      } catch (e) {
        console.error("RPC2 获取最新状态失败:", e);
        failureStreakRef.current += 1;
        if (failureStreakRef.current >= 2) {
          setShowCallout(false);
        }
      } finally {
        running = false;
        if (!stopped) {
          timer = window.setTimeout(fetchLatest, intervalMs);
        }
      }
    };

    void fetchLatest();

    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [call, notifyRefreshCallbacks]);

  const contextValue = useMemo(
    () => ({ live_data, showCallout, onRefresh }),
    [live_data, showCallout, onRefresh]
  );

  return <LiveDataContext.Provider value={contextValue}>{children}</LiveDataContext.Provider>;
};

export const useLiveData = () => useContext(LiveDataContext);

export default LiveDataContext;
