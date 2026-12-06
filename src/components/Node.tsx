import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { TrendingUp, ArrowUp, ArrowDown, Activity, Upload, Download } from "lucide-react";
import type { TFunction } from "i18next";

import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

import type { NodeBasicInfo } from "@/contexts/NodeListContext";
import type { LiveData, Record } from "../types/LiveData";
import { getOSImage, getOSName } from "@/utils";
import {
  formatBytes,
  formatUsedTotalBytes,
  resolveExpireTimestamp,
} from "@/utils/unitHelper";
import { useTheme } from "@/contexts/ThemeContext";
import {
  type PingHistoryPoint,
  type PingStats,
  usePingStats,
} from "@/hooks/usePingStats";

import Flag from "./Flag";
import PriceTags from "./PriceTags";
import AdaptiveChart from "./AdaptiveChart";
import MiniPingChartFloat from "./MiniPingChartFloat";
import SpaLink from "./SpaLink";
import Tips from "./ui/tips";

// --- Helper Functions ---

export function formatUptime(seconds: number, t: TFunction): string {
  if (!seconds || seconds < 0) return `0 ${t("nodeCard.time_second")}`;
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const parts = [];
  if (d) parts.push(`${d} ${t("nodeCard.time_day")}`);
  if (h) parts.push(`${h} ${t("nodeCard.time_hour")}`);
  if (m) parts.push(`${m} ${t("nodeCard.time_minute")}`);
  if (s || parts.length === 0) parts.push(`${s} ${t("nodeCard.time_second")}`);
  return parts.join(" ");
}

export function getTrafficPercentage(
  totalUp: number,
  totalDown: number,
  limit: number,
  type: "max" | "min" | "sum" | "up" | "down"
) {
  if (limit === 0) return 0;
  switch (type) {
    case "max":
      return (Math.max(totalUp, totalDown) / limit) * 100;
    case "min":
      return (Math.min(totalUp, totalDown) / limit) * 100;
    case "sum":
      return ((totalUp + totalDown) / limit) * 100;
    case "up":
      return (totalUp / limit) * 100;
    case "down":
      return (totalDown / limit) * 100;
    default:
      return 0;
  }
}

export function getTrafficUsed(
  totalUp: number,
  totalDown: number,
  type: "max" | "min" | "sum" | "up" | "down"
) {
  switch (type) {
    case "max":
      return Math.max(totalUp, totalDown);
    case "min":
      return Math.min(totalUp, totalDown);
    case "sum":
      return totalUp + totalDown;
    case "up":
      return totalUp;
    case "down":
      return totalDown;
    default:
      return 0;
  }
}

export function formatTrafficPercentage(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0%";
  if (value >= 100) return `${value.toFixed(1)}%`;
  if (value >= 10) return `${value.toFixed(1)}%`;
  if (value >= 1) return `${value.toFixed(2)}%`;
  if (value >= 0.01) return `${value.toFixed(3)}%`;
  return "<0.01%";
}

export function formatTrafficLimitLabel(
  type: "max" | "min" | "sum" | "up" | "down",
  t: TFunction
): string {
  switch (type) {
    case "max":
      return t("nodeCard.trafficLimitMax", { defaultValue: "MAX 限额" });
    case "min":
      return t("nodeCard.trafficLimitMin", { defaultValue: "MIN 限额" });
    case "up":
      return t("nodeCard.trafficLimitUp", { defaultValue: "上传限额" });
    case "down":
      return t("nodeCard.trafficLimitDown", { defaultValue: "下载限额" });
    case "sum":
    default:
      return t("nodeCard.trafficLimitSum", { defaultValue: "总和限额" });
  }
}

const PING_HISTORY_PLACEHOLDER_POINTS: PingHistoryPoint[] = Array.from(
  { length: 28 },
  (_, index) => ({
    time: `placeholder-${index}`,
    endTime: `placeholder-end-${index}`,
    latency: null,
    loss: null,
    total: 0,
    lost: 0,
  })
);

/**
 * 五档跨国友好延迟光谱（参考 SAO 延迟阶梯设计）：
 * - ≤60ms: 翠绿（同城/亚太极佳）
 * - 60~130ms: 青绿（亚太/美西优质）
 * - 130~230ms: 温和琥珀（欧美跨国日常直连，避免日常 200ms 误判为全红故障）
 * - 230~330ms: 暖橙（高延迟/绕路）
 * - >330ms 或全超时: 玫瑰红（严重拥塞/断联）
 */
function getLatencyBarClass(point: PingHistoryPoint, isLoaded: boolean): string {
  if (!isLoaded || point.total === 0) {
    return "bg-foreground/12 dark:bg-foreground/16";
  }
  if (point.latency === null) {
    // total > 0 && latency === null means 100% packet loss / timeout in this bucket
    return "bg-rose-500";
  }
  if (point.latency <= 60) return "bg-emerald-500";
  if (point.latency <= 130) return "bg-teal-500";
  if (point.latency <= 230) return "bg-amber-400 dark:bg-amber-500";
  if (point.latency <= 330) return "bg-orange-500";
  return "bg-rose-500";
}

/**
 * 四档科学丢包光谱：
 * - 0%: 翠绿
 * - 0.1%~5%: 琥珀（偶发轻微波动）
 * - 5%~20%: 暖橙（中度丢包）
 * - >20%: 玫瑰红（严重丢包）
 */
function getLossBarClass(point: PingHistoryPoint, isLoaded: boolean): string {
  if (!isLoaded || point.total === 0 || point.loss === null) {
    return "bg-foreground/12 dark:bg-foreground/16";
  }
  if (point.loss <= 0.1) return "bg-emerald-500";
  if (point.loss <= 5) return "bg-amber-400 dark:bg-amber-500";
  if (point.loss <= 20) return "bg-orange-500";
  return "bg-rose-500";
}

function formatHistoryWindow(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return "";
  const fmtStart = start.toLocaleString([], {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const end = new Date(endIso);
  if (Number.isNaN(end.getTime())) return fmtStart;
  const fmtEnd = end.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${fmtStart} ~ ${fmtEnd}`;
}

function PingHistoryStrip({
  label,
  value,
  points,
  metric,
  isLoaded,
  t,
}: {
  label: string;
  value: string;
  points: PingHistoryPoint[];
  metric: "latency" | "loss";
  isLoaded: boolean;
  t: TFunction;
}) {
  const [hoveredBucket, setHoveredBucket] = useState<{
    index: number;
    left: number;
    top: number;
    point: PingHistoryPoint;
  } | null>(null);

  const stripRef = useRef<HTMLDivElement | null>(null);
  const lastPointerTypeRef = useRef<string>("mouse");
  const isOpen = hoveredBucket !== null;

  useEffect(() => {
    if (!isOpen) return;
    const clear = () => setHoveredBucket(null);
    const handleOutside = (e: PointerEvent) => {
      if (stripRef.current && !stripRef.current.contains(e.target as Node)) {
        clear();
      }
    };
    window.addEventListener("scroll", clear, { passive: true });
    window.addEventListener("resize", clear, { passive: true });
    document.addEventListener("pointerdown", handleOutside);
    return () => {
      window.removeEventListener("scroll", clear);
      window.removeEventListener("resize", clear);
      document.removeEventListener("pointerdown", handleOutside);
    };
  }, [isOpen]);

  const showBucket = useCallback(
    (target: HTMLElement, point: PingHistoryPoint, index: number) => {
      if (!isLoaded || point.total === 0) return;
      const rect = target.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const clampedLeft = Math.max(105, Math.min(window.innerWidth - 105, centerX));
      setHoveredBucket({
        index,
        left: clampedLeft,
        top: rect.top - 6,
        point,
      });
    },
    [isLoaded]
  );

  return (
    <div className="min-w-0 rounded-md border border-border/55 bg-background/55 px-2 py-1.5">
      <div className="mb-1 flex items-center justify-between gap-1.5 text-[10px] leading-none">
        <span className="truncate text-foreground/75 font-medium">{label}</span>
        <span className="shrink-0 font-mono tabular-nums font-semibold text-foreground/90">
          {value}
        </span>
      </div>
      <div
        ref={stripRef}
        className="flex h-5 gap-[2px] items-stretch"
        onPointerDown={(e) => {
          lastPointerTypeRef.current = e.pointerType;
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setHoveredBucket(null);
        }}
      >
        {points.map((point, index) => {
          const barClass =
            metric === "latency"
              ? getLatencyBarClass(point, isLoaded)
              : getLossBarClass(point, isLoaded);
          const isHovered = hoveredBucket?.index === index;

          return (
            <span
              key={`${point.time}-${index}`}
              className={`flex-1 min-w-[2px] rounded-[2px] transition-transform duration-100 ${barClass} ${
                isHovered ? "scale-y-115 brightness-110 ring-1 ring-foreground/35 z-10" : ""
              }`}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") showBucket(e.currentTarget, point, index);
              }}
              onClick={(e) => {
                // Touch / pen: tap a block to show it, tap again to hide
                if (lastPointerTypeRef.current === "mouse") return;
                if (isHovered) setHoveredBucket(null);
                else showBucket(e.currentTarget, point, index);
              }}
            />
          );
        })}
      </div>

      {hoveredBucket &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{
              position: "fixed",
              left: hoveredBucket.left,
              top: hoveredBucket.top,
              transform: "translate(-50%, -100%)",
              zIndex: 85,
            }}
            className="pointer-events-none whitespace-nowrap rounded-md border border-border/80 bg-popover/95 px-2 py-1 text-[11px] text-popover-foreground shadow-md backdrop-blur-md"
          >
            <div className="font-mono text-[10px] text-muted-foreground">
              {formatHistoryWindow(hoveredBucket.point.time, hoveredBucket.point.endTime)}
            </div>
            <div className="mt-0.5 flex items-center gap-2 font-mono tabular-nums">
              <span>
                {t("nodeCard.ping")}:{" "}
                <strong>
                  {hoveredBucket.point.latency !== null
                    ? `${Math.round(hoveredBucket.point.latency)} ms`
                    : t("nodeCard.timeout", { defaultValue: "超时" })}
                </strong>
              </span>
              <span className="text-muted-foreground">·</span>
              <span>
                {t("chart.lossRate")}:{" "}
                <strong>
                  {hoveredBucket.point.loss !== null
                    ? `${hoveredBucket.point.loss.toFixed(1)}%`
                    : "--"}
                </strong>
              </span>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

function PingTaskTabs({
  pingStats,
  selectedTaskId,
  onSelectTask,
  t,
}: {
  pingStats: PingStats;
  selectedTaskId: number | null;
  onSelectTask: (id: number | null) => void;
  t: TFunction;
}) {
  if (pingStats.tasks.length <= 1) return null;

  return (
    <div className="flex items-center gap-1 overflow-x-auto scrollbar-none pb-0.5">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSelectTask(null);
        }}
        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] leading-none font-medium transition-colors cursor-pointer ${
          selectedTaskId === null
            ? "bg-primary text-primary-foreground shadow-xs"
            : "border border-border/55 bg-background/65 text-foreground/75 hover:bg-background hover:text-foreground"
        }`}
      >
        {t("ping.allCarriers", { defaultValue: "全部" })}
      </button>
      {pingStats.tasks.map((task) => {
        const active = selectedTaskId === task.id;
        return (
          <button
            key={task.id}
            type="button"
            title={task.name}
            onClick={(e) => {
              e.stopPropagation();
              onSelectTask(active ? null : task.id);
            }}
            className={`shrink-0 max-w-[5.25rem] truncate rounded px-1.5 py-0.5 text-[10px] leading-none font-medium transition-colors cursor-pointer ${
              active
                ? "bg-primary text-primary-foreground shadow-xs"
                : "border border-border/55 bg-background/65 text-foreground/75 hover:bg-background hover:text-foreground"
            }`}
          >
            {task.name}
          </button>
        );
      })}
    </div>
  );
}

function PingQualityBars({
  pingStats,
  selectedTaskId,
  onSelectTask,
  t,
  compactHeader = false,
}: {
  pingStats: PingStats;
  selectedTaskId: number | null;
  onSelectTask: (id: number | null) => void;
  t: TFunction;
  compactHeader?: boolean;
}) {
  const activeTask =
    selectedTaskId !== null
      ? pingStats.tasks.find((item) => item.id === selectedTaskId) ?? null
      : null;

  const activeHistory = activeTask ? activeTask.history : pingStats.history;
  const historyPoints =
    pingStats.hasData && activeHistory.length > 0
      ? activeHistory
      : PING_HISTORY_PLACEHOLDER_POINTS;

  const displayLatency = activeTask ? activeTask.avgLatency : pingStats.avgLatency;
  const displayLoss = activeTask ? activeTask.avgLoss : pingStats.avgLoss;
  const displayVolatility = activeTask ? activeTask.volatility : pingStats.avgVolatility;

  const statusText = pingStats.hasData
    ? `${displayVolatility.toFixed(1)} ${t("chart.volatility")}`
    : pingStats.isLoaded
      ? t("nodeCard.noPingData")
      : "--";
  const latencyValue =
    pingStats.hasData && displayLatency !== null
      ? `${Math.round(displayLatency)} ms`
      : "-- ms";
  const lossValue = pingStats.hasData ? `${displayLoss.toFixed(1)}%` : "--%";

  return (
    <div className="space-y-1.5">
      {!compactHeader && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground text-xs sm:text-sm truncate">
            {t("nodeCard.pingStats")}
          </span>
          <span className="font-mono tabular-nums text-[11px] text-muted-foreground shrink-0">
            {statusText}
          </span>
        </div>
      )}

      {pingStats.hasData && pingStats.tasks.length > 1 && (
        <PingTaskTabs
          pingStats={pingStats}
          selectedTaskId={selectedTaskId}
          onSelectTask={onSelectTask}
          t={t}
        />
      )}

      {(!pingStats.isLoaded || pingStats.hasData) && (
        <div className="grid grid-cols-2 gap-2">
          <PingHistoryStrip
            label={t("nodeCard.ping", { defaultValue: "延迟" })}
            value={latencyValue}
            points={historyPoints}
            metric="latency"
            isLoaded={pingStats.isLoaded}
            t={t}
          />
          <PingHistoryStrip
            label={t("chart.lossRate", { defaultValue: "丢包" })}
            value={lossValue}
            points={historyPoints}
            metric="loss"
            isLoaded={pingStats.isLoaded}
            t={t}
          />
        </div>
      )}
    </div>
  );
}

// --- Components ---

interface NodeProps {
  basic: NodeBasicInfo;
  live: Record | undefined;
  online: boolean;
  pingStatsEnabled?: boolean;
}

const Node = ({ basic, live, online, pingStatsEnabled = false }: NodeProps) => {
  const [t] = useTranslation();
  const { guestDisplay, themeConfig } = useTheme();
  const pingStats = usePingStats(basic.uuid, 24, pingStatsEnabled);
  const [selectedPingTaskId, setSelectedPingTaskId] = useState<number | null>(null);
  const showPrice = guestDisplay.showPrice;
  const showExpiredAt = guestDisplay.showExpiredAt;

  // Reset selected task if it disappears
  useEffect(() => {
    if (
      selectedPingTaskId !== null &&
      pingStats.isLoaded &&
      !pingStats.tasks.some((item) => item.id === selectedPingTaskId)
    ) {
      setSelectedPingTaskId(null);
    }
  }, [pingStats.isLoaded, pingStats.tasks, selectedPingTaskId]);

  const defaultLive = {
    cpu: { usage: 0 },
    ram: { used: 0 },
    swap: { used: 0 },
    load: { load1: 0, load5: 0, load15: 0 },
    disk: { used: 0 },
    network: { up: 0, down: 0, totalUp: 0, totalDown: 0 },
    connections: { tcp: 0, udp: 0 },
    uptime: 0,
    process: 0,
    message: "",
    updated_at: "",
  } as Record;

  const liveData = live || defaultLive;

  const memoryUsagePercent = basic.mem_total
    ? (liveData.ram.used / basic.mem_total) * 100
    : 0;
  const swapUsagePercent = basic.swap_total
    ? (liveData.swap.used / basic.swap_total) * 100
    : 0;
  const diskUsagePercent = basic.disk_total
    ? (liveData.disk.used / basic.disk_total) * 100
    : 0;

  const uploadSpeed = formatBytes(liveData.network.up);
  const downloadSpeed = formatBytes(liveData.network.down);
  const totalUpload = formatBytes(liveData.network.totalUp);
  const totalDownload = formatBytes(liveData.network.totalDown);
  const trafficLimitType = basic.traffic_limit_type ?? "sum";
  const trafficUsed = getTrafficUsed(
    liveData.network.totalUp,
    liveData.network.totalDown,
    trafficLimitType
  );
  const trafficPercentage = getTrafficPercentage(
    liveData.network.totalUp,
    liveData.network.totalDown,
    basic.traffic_limit,
    trafficLimitType
  );

  const load1 = liveData.load?.load1 ?? 0;
  const load5 = liveData.load?.load5 ?? 0;
  const load15 = liveData.load?.load15 ?? 0;

  // Sublabels & Hover Details for CPU, RAM, Disk
  const cpuSubLabel =
    basic.cpu_cores > 0
      ? t("nodeCard.coresCount", {
          count: basic.cpu_cores,
          defaultValue: `${basic.cpu_cores} 核`,
        })
      : `${liveData.cpu.usage.toFixed(1)}%`;

  const ramSubLabel = themeConfig.showRamDiskTotal
    ? formatUsedTotalBytes(liveData.ram.used, basic.mem_total)
    : formatBytes(liveData.ram.used);

  const diskSubLabel = themeConfig.showRamDiskTotal
    ? formatUsedTotalBytes(liveData.disk.used, basic.disk_total)
    : formatBytes(liveData.disk.used);

  const cpuHoverDetails = (
    <div className="space-y-1 leading-snug">
      <div className="font-semibold text-foreground break-words">
        {basic.cpu_name || "CPU"}
      </div>
      <div className="text-[11px] text-muted-foreground">
        {[
          basic.cpu_cores > 0
            ? t("nodeCard.coresCount", {
                count: basic.cpu_cores,
                defaultValue: `${basic.cpu_cores} 核`,
              })
            : null,
          basic.arch || null,
          basic.virtualization || null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </div>
      <div className="font-mono tabular-nums text-[11px] text-muted-foreground">
        {t("nodeCard.load")}: {load1.toFixed(2)} / {load5.toFixed(2)} / {load15.toFixed(2)}
      </div>
      <div className="font-mono tabular-nums text-[11px] text-muted-foreground">
        {t("chart.usage")}: {liveData.cpu.usage.toFixed(1)}%
      </div>
    </div>
  );

  const ramHoverDetails = (
    <div className="space-y-1 leading-snug font-mono tabular-nums">
      <div className="font-sans font-semibold text-foreground">{t("nodeCard.ram")}</div>
      <div className="text-[11px] text-muted-foreground">
        {formatBytes(liveData.ram.used)} / {formatBytes(basic.mem_total)} (
        {memoryUsagePercent.toFixed(1)}%)
      </div>
      <div className="text-[11px] text-muted-foreground pt-0.5 border-t border-border/50">
        {t("nodeCard.swap")}:{" "}
        {basic.swap_total > 0
          ? `${formatBytes(liveData.swap.used)} / ${formatBytes(basic.swap_total)} (${swapUsagePercent.toFixed(1)}%)`
          : t("nodeCard.swapDisabled", { defaultValue: "未启用" })}
      </div>
    </div>
  );

  const diskHoverDetails = (
    <div className="space-y-1 leading-snug font-mono tabular-nums">
      <div className="font-sans font-semibold text-foreground">{t("nodeCard.disk")}</div>
      <div className="text-[11px] text-muted-foreground">
        {formatBytes(liveData.disk.used)} / {formatBytes(basic.disk_total)} (
        {diskUsagePercent.toFixed(1)}%)
      </div>
      {basic.disk_total > 0 && (
        <div className="text-[11px] text-muted-foreground pt-0.5 border-t border-border/50">
          {t("nodeCard.diskFree", { defaultValue: "剩余" })}:{" "}
          {formatBytes(Math.max(0, basic.disk_total - liveData.disk.used))}
        </div>
      )}
    </div>
  );

  const activeTask =
    selectedPingTaskId !== null
      ? pingStats.tasks.find((item) => item.id === selectedPingTaskId) ?? null
      : null;

  // Layout-specific styles
  const cardStyles = {
    classic:
      "flex h-full w-full flex-col transition-all duration-200 hover:shadow-lg hover:border-primary/50 overflow-hidden group border",
    modern:
      "flex h-full w-full flex-col transition-all duration-200 hover:shadow-lg overflow-hidden group border-none bg-gradient-to-br from-card to-card/50 shadow-sm",
    minimal:
      "flex h-full w-full flex-col transition-all duration-200 hover:shadow-md overflow-hidden group bg-gradient-to-br from-muted/40 to-muted/20 rounded-xl border border-border/50",
    detailed:
      "flex h-full w-full flex-col transition-all duration-200 hover:shadow-xl overflow-hidden group border-2 shadow-md hover:border-primary/30",
    compact:
      "flex h-full w-full flex-col transition-all duration-200 hover:shadow-lg hover:border-primary/50 overflow-hidden group border",
  };

  const headerStyles = {
    classic: "pb-2 pt-4 px-4 space-y-0",
    modern: "pb-3 pt-3 px-4 space-y-0 bg-primary/5 border-b border-primary/10",
    minimal: "pb-2 pt-4 px-4 space-y-0",
    detailed:
      "pb-3 pt-5 px-5 space-y-0 bg-gradient-to-r from-primary/20 via-primary/10 to-primary/20 border-b-2",
    compact: "pb-2 pt-4 px-4 space-y-0",
  };

  // flex-1 ensures CardFooter always pins cleanly at the bottom across cards in the same row
  const contentStyles = {
    classic: "flex-1 flex flex-col px-4 pb-2 pt-4",
    modern:
      "flex-1 flex flex-col px-4 pb-2 pt-4 bg-gradient-to-b from-background/50 to-transparent",
    minimal: "flex-1 flex flex-col px-4 pb-2 pt-3",
    detailed:
      "flex-1 flex flex-col px-5 pb-2 pt-4 bg-gradient-to-b from-background to-muted/10",
    compact: "flex-1 flex flex-col px-4 pb-2 pt-3",
  };

  const footerStyles = {
    classic: "mt-auto shrink-0 pb-3 pt-1 px-4 flex justify-between items-center",
    modern:
      "mt-auto shrink-0 pb-3 pt-2 px-4 flex justify-between items-center bg-muted/20 border-t",
    minimal: "mt-auto shrink-0 pb-3 pt-1 px-4 flex justify-between items-center",
    detailed:
      "mt-auto shrink-0 pb-4 pt-2 px-5 flex justify-between items-center bg-muted/30 border-t-2",
    compact: "mt-auto shrink-0 pb-3 pt-1 px-4 flex justify-between items-center",
  };

  const expireTs = resolveExpireTimestamp(basic.expired_at);
  const hasFooterContent = Boolean(
    (showPrice && basic.price !== 0 && basic.price !== undefined) ||
      (showExpiredAt && expireTs !== null) ||
      basic.ipv4 ||
      basic.ipv6 ||
      (basic.tags && basic.tags.trim() !== "")
  );

  return (
    <Card
      id={basic.uuid}
      className={cardStyles[themeConfig.cardLayout] || cardStyles.classic}
    >
      {/* Header: Identity & Status */}
      <CardHeader className={headerStyles[themeConfig.cardLayout] || headerStyles.classic}>
        <div className="flex justify-between items-start">
          <div className="flex flex-1 min-w-0 items-center gap-3 overflow-hidden">
            {themeConfig.cardLayout !== "detailed" && (
              <div className="flex-shrink-0">
                <Flag flag={basic.region} />
              </div>
            )}
            <div className="flex flex-col flex-1 min-w-0">
              <div className="flex flex-row min-w-0 items-center">
                <SpaLink
                  href={`/instance/${basic.uuid}`}
                  className="group-hover:text-primary transition-colors overflow-hidden flex-1"
                >
                  <h3
                    className={`font-bold truncate pr-2 tracking-tight ${
                      themeConfig.cardLayout === "detailed" ? "text-lg" : "text-base"
                    }`}
                  >
                    {basic.name}
                  </h3>
                </SpaLink>
                <div className="flex items-center gap-1 shrink-0">
                  {live?.message && <Tips color="#CE282E">{live.message}</Tips>}
                  <MiniPingChartFloat
                    uuid={basic.uuid}
                    hours={24}
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-primary"
                      >
                        <TrendingUp className="h-4 w-4" />
                      </Button>
                    }
                  />
                  <Badge
                    variant={online ? "default" : "destructive"}
                    className={online ? "bg-green-600 hover:bg-green-700" : ""}
                  >
                    {online ? t("nodeCard.online") : t("nodeCard.offline")}
                  </Badge>
                </div>
              </div>
              <div className="flex items-center text-[11px] text-muted-foreground/85 gap-2 mt-0.5 min-w-0">
                <span className="flex items-center gap-1.5 bg-muted/50 px-1.5 py-0.5 rounded min-w-0 shrink-0 max-w-[45%]">
                  <img
                    src={getOSImage(basic.os)}
                    alt={basic.os}
                    className="w-3 h-3 flex-shrink-0"
                  />
                  <span className="truncate">{getOSName(basic.os)}</span>
                </span>
                {themeConfig.cardLayout === "detailed" && (
                  <span className="flex items-center gap-1 px-1.5 py-0.5 bg-primary/10 rounded text-primary shrink-0">
                    <Flag flag={basic.region} />
                  </span>
                )}
                <span className="opacity-40 shrink-0">•</span>
                <span className="truncate">{formatUptime(liveData.uptime, t)}</span>
              </div>
            </div>
          </div>
        </div>
      </CardHeader>

      {themeConfig.cardLayout !== "minimal" && <Separator className="opacity-50" />}

      {/* Main Content: Metrics */}
      <CardContent className={contentStyles[themeConfig.cardLayout] || contentStyles.classic}>
        {themeConfig.cardLayout === "compact" ? (
          (() => {
            const compactTrafficPct = basic.traffic_limit > 0 ? trafficPercentage : 0;
            const compactTrafficSub =
              basic.traffic_limit > 0
                ? formatUsedTotalBytes(trafficUsed, basic.traffic_limit)
                : `${formatBytes(liveData.network.totalUp + liveData.network.totalDown)} / ∞`;

            const compactPriceLine = (() => {
              if (basic.price === -1) return t("common.free", { defaultValue: "免费" });
              if (!basic.price || basic.price <= 0) return "--";
              const cycleLabel = (() => {
                if (basic.billing_cycle >= 27 && basic.billing_cycle <= 32)
                  return t("common.monthly");
                if (basic.billing_cycle >= 87 && basic.billing_cycle <= 95)
                  return t("common.quarterly");
                if (basic.billing_cycle >= 175 && basic.billing_cycle <= 185)
                  return t("common.semi_annual");
                if (basic.billing_cycle >= 360 && basic.billing_cycle <= 370)
                  return t("common.annual");
                if (basic.billing_cycle >= 720 && basic.billing_cycle <= 750)
                  return t("common.biennial");
                if (basic.billing_cycle >= 1080 && basic.billing_cycle <= 1150)
                  return t("common.triennial");
                if (basic.billing_cycle === -1) return t("common.once");
                return `${basic.billing_cycle}${t("nodeCard.time_day")}`;
              })();
              return `${basic.currency}${basic.price}/${cycleLabel}`;
            })();

            const compactExpiryLine = (() => {
              if (expireTs === null) {
                return t("common.long_term", { defaultValue: "长期" });
              }
              const diffDays = Math.ceil((expireTs - Date.now()) / (1000 * 60 * 60 * 24));
              if (diffDays <= 0) return t("common.expired", { defaultValue: "已到期" });
              if (diffDays > 36500) return t("common.long_term", { defaultValue: "长期" });
              return t("common.expired_in", {
                days: diffDays,
                defaultValue: `余${diffDays}天`,
              });
            })();

            const hasCompactBillingInfo =
              (showPrice && basic.price !== 0 && basic.price !== undefined) ||
              (showExpiredAt && expireTs !== null);

            const cpuCompactSub =
              basic.cpu_cores > 0
                ? `${t("nodeCard.coresCount", {
                    count: basic.cpu_cores,
                    defaultValue: `${basic.cpu_cores} 核`,
                  })} · ${load1.toFixed(2)}`
                : `${load1.toFixed(2)}, ${load5.toFixed(2)}, ${load15.toFixed(2)}`;

            return (
              <div className="space-y-2 text-sm">
                {/* 第一行：CPU / 内存 */}
                <div className="grid grid-cols-2 gap-x-3">
                  <div className="min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-muted-foreground text-xs">CPU</span>
                      <span className="font-mono tabular-nums text-xs text-foreground/80">
                        {liveData.cpu.usage.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary/70 rounded-full transition-transform duration-500 origin-left"
                        style={{
                          transform: `scaleX(${Math.min(liveData.cpu.usage, 100) / 100})`,
                        }}
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] font-mono tabular-nums text-muted-foreground text-left truncate">
                      {cpuCompactSub}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-muted-foreground text-xs">
                        {t("nodeCard.ram", { defaultValue: "内存" })}
                      </span>
                      <span className="font-mono tabular-nums text-xs text-foreground/80">
                        {memoryUsagePercent.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary/70 rounded-full transition-transform duration-500 origin-left"
                        style={{
                          transform: `scaleX(${Math.min(memoryUsagePercent, 100) / 100})`,
                        }}
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] font-mono tabular-nums text-muted-foreground text-right truncate">
                      {formatUsedTotalBytes(liveData.ram.used, basic.mem_total)}
                    </div>
                  </div>
                </div>

                {/* 第二行：硬盘 / 流量 */}
                <div className="grid grid-cols-2 gap-x-3">
                  <div className="min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-muted-foreground text-xs">
                        {t("nodeCard.disk", { defaultValue: "磁盘" })}
                      </span>
                      <span className="font-mono tabular-nums text-xs text-foreground/80">
                        {diskUsagePercent.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary/70 rounded-full transition-transform duration-500 origin-left"
                        style={{
                          transform: `scaleX(${Math.min(diskUsagePercent, 100) / 100})`,
                        }}
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] font-mono tabular-nums text-muted-foreground text-left truncate">
                      {formatUsedTotalBytes(liveData.disk.used, basic.disk_total)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-muted-foreground text-xs">
                        {t("nodeCard.totalTraffic", { defaultValue: "流量" })}
                      </span>
                      <span className="font-mono tabular-nums text-xs text-foreground/80">
                        {basic.traffic_limit > 0
                          ? formatTrafficPercentage(compactTrafficPct)
                          : "∞"}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                      {basic.traffic_limit > 0 && (
                        <div
                          className="h-full bg-primary/70 rounded-full transition-transform duration-500 origin-left"
                          style={{
                            transform: `scaleX(${Math.min(compactTrafficPct, 100) / 100})`,
                          }}
                        />
                      )}
                    </div>
                    <div className="mt-0.5 text-[10px] font-mono tabular-nums text-muted-foreground text-right truncate">
                      {compactTrafficSub}
                    </div>
                  </div>
                </div>

                <Separator className="opacity-30" />

                {/* 第三行：实时网速 / 累计流量 / 账单 */}
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="min-w-0 rounded-md bg-muted/40 px-2 py-1.5 flex flex-col justify-center gap-0.5">
                    <span className="flex items-center font-mono tabular-nums text-[11px] text-green-600 dark:text-green-400 truncate">
                      <Upload className="h-3 w-3 mr-1 shrink-0" />
                      {uploadSpeed}/s
                    </span>
                    <span className="flex items-center font-mono tabular-nums text-[11px] text-blue-600 dark:text-blue-400 truncate">
                      <Download className="h-3 w-3 mr-1 shrink-0" />
                      {downloadSpeed}/s
                    </span>
                  </div>
                  <div className="min-w-0 rounded-md bg-muted/40 px-2 py-1.5 flex flex-col justify-center gap-0.5">
                    <span className="flex items-center font-mono tabular-nums text-[11px] text-muted-foreground truncate">
                      <ArrowUp className="h-3 w-3 mr-1 shrink-0" />
                      {totalUpload}
                    </span>
                    <span className="flex items-center font-mono tabular-nums text-[11px] text-muted-foreground truncate">
                      <ArrowDown className="h-3 w-3 mr-1 shrink-0" />
                      {totalDownload}
                    </span>
                  </div>
                  <div className="min-w-0 rounded-md bg-muted/40 px-2 py-1.5 flex flex-col justify-center gap-0.5 items-end">
                    {hasCompactBillingInfo ? (
                      <>
                        {showPrice && basic.price !== 0 && (
                          <span className="font-mono tabular-nums text-[11px] text-muted-foreground truncate w-full text-right">
                            {compactPriceLine}
                          </span>
                        )}
                        {showExpiredAt && expireTs !== null && (
                          <span className="font-mono tabular-nums text-[11px] text-muted-foreground truncate w-full text-right">
                            {compactExpiryLine}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="font-mono text-[11px] text-muted-foreground/40 text-right">
                        --
                      </span>
                    )}
                  </div>
                </div>

                <Separator className="opacity-30" />

                {themeConfig.cardDesign !== "text" ? (
                  <PingQualityBars
                    pingStats={pingStats}
                    selectedTaskId={selectedPingTaskId}
                    onSelectTask={setSelectedPingTaskId}
                    t={t}
                    compactHeader
                  />
                ) : (
                  <div className="space-y-1">
                    {pingStats.hasData && pingStats.tasks.length > 1 && (
                      <PingTaskTabs
                        pingStats={pingStats}
                        selectedTaskId={selectedPingTaskId}
                        onSelectTask={setSelectedPingTaskId}
                        t={t}
                      />
                    )}
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground text-xs">
                        {t("nodeCard.pingStats")}
                      </span>
                      {pingStats.hasData ? (
                        <div className="flex gap-2.5 font-mono tabular-nums text-xs text-muted-foreground">
                          <span>
                            {Math.round(
                              (activeTask ? activeTask.avgLatency : pingStats.avgLatency) ?? 0
                            )}{" "}
                            ms
                          </span>
                          <span>
                            {(activeTask ? activeTask.avgLoss : pingStats.avgLoss).toFixed(1)}%{" "}
                            {t("chart.lossRate")}
                          </span>
                          <span>
                            {(activeTask
                              ? activeTask.volatility
                              : pingStats.avgVolatility
                            ).toFixed(1)}{" "}
                            {t("chart.volatility")}
                          </span>
                        </div>
                      ) : !pingStats.isLoaded ? (
                        <div className="flex gap-3 font-mono text-xs text-muted-foreground/70">
                          <span>--% {t("chart.lossRate")}</span>
                          <span>-- {t("chart.volatility")}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground/70 italic">
                          {t("nodeCard.noPingData")}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        ) : (
          /* ── Classic / Modern / Minimal / Detailed Layouts ── */
          <>
            {/* Hardware Gauges Grid */}
            <div
              className={`grid mb-4 ${
                themeConfig.cardLayout === "minimal"
                  ? "grid-cols-3 gap-2"
                  : themeConfig.cardLayout === "detailed"
                    ? "grid-cols-3 gap-3"
                    : "grid-cols-3 gap-1.5"
              }`}
            >
              <AdaptiveChart
                value={liveData.cpu.usage}
                label={t("nodeCard.cpu", { defaultValue: "CPU" })}
                subLabel={cpuSubLabel}
                hoverDetails={cpuHoverDetails}
                animate
              />
              <AdaptiveChart
                value={memoryUsagePercent}
                label={t("nodeCard.ram", { defaultValue: "内存" })}
                subLabel={ramSubLabel}
                hoverDetails={ramHoverDetails}
                animate
              />
              <AdaptiveChart
                value={diskUsagePercent}
                label={t("nodeCard.disk", { defaultValue: "磁盘" })}
                subLabel={diskSubLabel}
                hoverDetails={diskHoverDetails}
                animate
              />
            </div>

            {/* Network & Ping Stats Container */}
            <div
              className={`rounded-lg p-3 space-y-2 text-sm ${
                themeConfig.cardLayout === "modern"
                  ? "bg-primary/5 border border-primary/10"
                  : themeConfig.cardLayout === "minimal"
                    ? "bg-background/50 border border-border/30"
                    : themeConfig.cardLayout === "detailed"
                      ? "bg-muted/40 border-2 border-muted"
                      : "bg-muted/30"
              }`}
            >
              <div className="flex justify-between items-center gap-2">
                <span className="text-muted-foreground flex items-center gap-1 shrink-0">
                  <Activity className="h-3 w-3" /> {t("nodeCard.networkSpeed")}
                </span>
                <div className="flex gap-3 font-mono tabular-nums text-xs">
                  <span className="flex items-center text-green-600 dark:text-green-400">
                    <ArrowUp className="h-3 w-3 mr-0.5" /> {uploadSpeed}/s
                  </span>
                  <span className="flex items-center text-blue-600 dark:text-blue-400">
                    <ArrowDown className="h-3 w-3 mr-0.5" /> {downloadSpeed}/s
                  </span>
                </div>
              </div>

              <Separator className="opacity-30" />

              <div className="flex justify-between items-center gap-2">
                <span className="text-muted-foreground flex items-center gap-1 shrink-0">
                  {t("nodeCard.totalTraffic")}
                </span>
                <div className="flex gap-3 font-mono tabular-nums text-xs text-muted-foreground">
                  <span className="flex items-center">
                    <ArrowUp className="h-3 w-3 mr-0.5" /> {totalUpload}
                  </span>
                  <span className="flex items-center">
                    <ArrowDown className="h-3 w-3 mr-0.5" /> {totalDownload}
                  </span>
                </div>
              </div>

              <Separator className="opacity-30" />

              {/* Ping Statistics */}
              {themeConfig.cardDesign !== "text" ? (
                <PingQualityBars
                  pingStats={pingStats}
                  selectedTaskId={selectedPingTaskId}
                  onSelectTask={setSelectedPingTaskId}
                  t={t}
                />
              ) : (
                <div className="space-y-1.5">
                  {pingStats.hasData && pingStats.tasks.length > 1 && (
                    <PingTaskTabs
                      pingStats={pingStats}
                      selectedTaskId={selectedPingTaskId}
                      onSelectTask={setSelectedPingTaskId}
                      t={t}
                    />
                  )}
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-muted-foreground truncate">
                      {t("nodeCard.pingStats")}
                    </span>
                    {pingStats.hasData ? (
                      <div className="flex gap-2.5 font-mono tabular-nums text-xs text-muted-foreground shrink-0">
                        <span>
                          {Math.round(
                            (activeTask ? activeTask.avgLatency : pingStats.avgLatency) ?? 0
                          )}{" "}
                          ms
                        </span>
                        <span>
                          {(activeTask ? activeTask.avgLoss : pingStats.avgLoss).toFixed(1)}%{" "}
                          {t("chart.lossRate")}
                        </span>
                        <span>
                          {(activeTask
                            ? activeTask.volatility
                            : pingStats.avgVolatility
                          ).toFixed(1)}{" "}
                          {t("chart.volatility")}
                        </span>
                      </div>
                    ) : !pingStats.isLoaded ? (
                      <div className="flex gap-3 font-mono text-xs text-muted-foreground/70">
                        <span>--% {t("chart.lossRate")}</span>
                        <span>-- {t("chart.volatility")}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground/70 italic">
                        {t("nodeCard.noPingData")}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Traffic Limit Progress (only rendered when limit > 0) */}
              {basic.traffic_limit > 0 && (
                <div className="mt-2 pt-1 border-t border-border/30">
                  <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                    <span>{formatTrafficLimitLabel(trafficLimitType, t)}</span>
                    <span className="font-mono tabular-nums">
                      {formatUsedTotalBytes(trafficUsed, basic.traffic_limit)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-transform duration-500 origin-left ${
                        trafficPercentage >= 90
                          ? "bg-rose-500"
                          : trafficPercentage >= 75
                            ? "bg-amber-500"
                            : "bg-primary/75"
                      }`}
                      style={{
                        transform: `scaleX(${Math.min(trafficPercentage, 100) / 100})`,
                      }}
                    />
                  </div>
                  <div className="mt-1 flex justify-end text-[10px] font-mono tabular-nums text-muted-foreground">
                    <span>{formatTrafficPercentage(trafficPercentage)}</span>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>

      {/* Footer: Price & IP / Tags (flush bottom-aligned across every row) */}
      {themeConfig.cardLayout === "compact" ? (
        basic.tags &&
        basic.tags.trim() !== "" && (
          <CardFooter className={footerStyles.compact}>
            <PriceTags
              hidden={false}
              price={0}
              tags={basic.tags}
              ip4={undefined}
              ip6={undefined}
            />
          </CardFooter>
        )
      ) : (
        hasFooterContent && (
          <CardFooter
            className={footerStyles[themeConfig.cardLayout] || footerStyles.classic}
          >
            <PriceTags
              hidden={false}
              price={basic.price}
              billing_cycle={basic.billing_cycle}
              expired_at={basic.expired_at}
              currency={basic.currency}
              tags={basic.tags}
              ip4={basic.ipv4}
              ip6={basic.ipv6}
              showPrice={showPrice}
              showExpiredAt={showExpiredAt}
            />
          </CardFooter>
        )
      )}
    </Card>
  );
};

export default Node;

// --- NodeGrid Component ---

type NodeGridProps = {
  nodes: NodeBasicInfo[];
  liveData: LiveData;
  preserveOrder?: boolean;
};

type QueuedPingStatsRow = {
  rowIndex: number;
  uuids: string[];
};

const NODE_GRID_MIN_COLUMN_WIDTH = 340;
const NODE_GRID_GAP = 24;
const PING_STATS_ROW_LOAD_DELAY_MS = 400;
const PING_STATS_ROW_ROOT_MARGIN = "360px 0px";

export const NodeGrid = ({
  nodes,
  liveData,
  preserveOrder = false,
}: NodeGridProps) => {
  const gridRef = React.useRef<HTMLDivElement | null>(null);
  const [columns, setColumns] = React.useState(1);
  const { themeConfig } = useTheme();
  const isCompact = themeConfig.cardLayout === "compact";
  const NODE_GRID_MIN_COL = isCompact ? 320 : NODE_GRID_MIN_COLUMN_WIDTH;
  const [pingStatsActiveNodes, setPingStatsActiveNodes] = React.useState<Set<string>>(
    () => new Set()
  );
  const pingStatsActiveNodesRef = React.useRef(pingStatsActiveNodes);
  const rowUuidsByIndexRef = React.useRef<string[][]>([]);
  const activeRowItemsRef = React.useRef<Map<number, Set<string>>>(new Map());
  const queuedRowsRef = React.useRef<QueuedPingStatsRow[]>([]);
  const queuedRowKeysRef = React.useRef<Set<string>>(new Set());
  const rowLoadTimerRef = React.useRef<number | null>(null);
  const processNextRowRef = React.useRef<() => void>(() => {});

  React.useEffect(() => {
    pingStatsActiveNodesRef.current = pingStatsActiveNodes;
  }, [pingStatsActiveNodes]);

  React.useEffect(() => {
    processNextRowRef.current = () => {
      if (rowLoadTimerRef.current !== null) return;

      const queuedRow = queuedRowsRef.current.shift();
      if (!queuedRow) return;

      const rowKey = String(queuedRow.rowIndex);
      queuedRowKeysRef.current.delete(rowKey);
      const rowIsActive = (activeRowItemsRef.current.get(queuedRow.rowIndex)?.size || 0) > 0;
      const pendingUuids = rowIsActive
        ? queuedRow.uuids.filter((uuid) => !pingStatsActiveNodesRef.current.has(uuid))
        : [];

      if (pendingUuids.length > 0) {
        setPingStatsActiveNodes((previous) => {
          const next = new Set(previous);
          pendingUuids.forEach((uuid) => next.add(uuid));
          pingStatsActiveNodesRef.current = next;
          return next;
        });
      }

      rowLoadTimerRef.current = window.setTimeout(() => {
        rowLoadTimerRef.current = null;
        processNextRowRef.current();
      }, PING_STATS_ROW_LOAD_DELAY_MS);
    };

    return () => {
      if (rowLoadTimerRef.current !== null) {
        window.clearTimeout(rowLoadTimerRef.current);
        rowLoadTimerRef.current = null;
      }
    };
  }, []);

  const deactivatePingStatsRow = React.useCallback((rowIndex: number) => {
    const rowUuids = rowUuidsByIndexRef.current[rowIndex] || [];
    const rowKey = String(rowIndex);
    queuedRowKeysRef.current.delete(rowKey);
    queuedRowsRef.current = queuedRowsRef.current.filter(
      (queuedRow) => queuedRow.rowIndex !== rowIndex
    );

    if (rowUuids.length === 0) return;

    setPingStatsActiveNodes((previous) => {
      const next = new Set(previous);
      let changed = false;
      rowUuids.forEach((uuid) => {
        if (next.delete(uuid)) {
          changed = true;
        }
      });

      if (!changed) return previous;
      pingStatsActiveNodesRef.current = next;
      return next;
    });
  }, []);

  const enqueuePingStatsRow = React.useCallback((rowIndex: number, rowUuids: string[]) => {
    if (rowUuids.length === 0) return;
    if ((activeRowItemsRef.current.get(rowIndex)?.size || 0) === 0) return;

    const pendingUuids = rowUuids.filter(
      (uuid) => !pingStatsActiveNodesRef.current.has(uuid)
    );
    if (pendingUuids.length === 0) return;

    const rowKey = String(rowIndex);
    if (queuedRowKeysRef.current.has(rowKey)) return;

    queuedRowKeysRef.current.add(rowKey);
    queuedRowsRef.current.push({ rowIndex, uuids: rowUuids });
    processNextRowRef.current();
  }, []);

  const markPingStatsRowItem = React.useCallback(
    (rowIndex: number, uuid: string, isActive: boolean) => {
      const activeRows = activeRowItemsRef.current;
      const rowItems = activeRows.get(rowIndex) || new Set<string>();

      if (isActive) {
        rowItems.add(uuid);
        activeRows.set(rowIndex, rowItems);
        enqueuePingStatsRow(rowIndex, rowUuidsByIndexRef.current[rowIndex] || []);
        return;
      }

      rowItems.delete(uuid);
      if (rowItems.size > 0) {
        activeRows.set(rowIndex, rowItems);
        return;
      }

      activeRows.delete(rowIndex);
      deactivatePingStatsRow(rowIndex);
    },
    [deactivatePingStatsRow, enqueuePingStatsRow]
  );

  React.useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const updateColumns = () => {
      const computedStyle = window.getComputedStyle(grid);
      const columnGap = Number.parseFloat(computedStyle.columnGap) || NODE_GRID_GAP;
      const nextColumns = Math.max(
        1,
        Math.floor((grid.clientWidth + columnGap) / (NODE_GRID_MIN_COL + columnGap))
      );
      setColumns((previous) => (previous === nextColumns ? previous : nextColumns));
    };

    updateColumns();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateColumns);
      return () => window.removeEventListener("resize", updateColumns);
    }

    const resizeObserver = new ResizeObserver(updateColumns);
    resizeObserver.observe(grid);

    return () => resizeObserver.disconnect();
  }, [NODE_GRID_MIN_COL]);

  const onlineKey = React.useMemo(
    () => [...(liveData?.online ?? [])].sort().join("|"),
    [liveData?.online]
  );
  const onlineNodes = React.useMemo(
    () => (onlineKey ? onlineKey.split("|") : []),
    [onlineKey]
  );

  const sortedNodes = React.useMemo(() => {
    if (preserveOrder) {
      return nodes;
    }
    return [...nodes].sort((a, b) => {
      const aOnline = onlineNodes.includes(a.uuid);
      const bOnline = onlineNodes.includes(b.uuid);

      if (aOnline !== bOnline) {
        return aOnline ? -1 : 1;
      }

      return a.weight - b.weight;
    });
  }, [nodes, onlineNodes, preserveOrder]);

  // Only recompute rows when the actual order changes, not on every 2s live-data poll.
  // Otherwise the IntersectionObserver below is torn down and ping stats re-queued constantly.
  const orderKey = React.useMemo(
    () => sortedNodes.map((node) => node.uuid).join("|"),
    [sortedNodes]
  );

  const rowUuidsByIndex = React.useMemo(() => {
    const rows: string[][] = [];
    const uuids = orderKey ? orderKey.split("|") : [];
    uuids.forEach((uuid, index) => {
      const rowIndex = Math.floor(index / columns);
      if (!rows[rowIndex]) rows[rowIndex] = [];
      rows[rowIndex].push(uuid);
    });
    return rows;
  }, [orderKey, columns]);

  React.useEffect(() => {
    rowUuidsByIndexRef.current = rowUuidsByIndex;
  }, [rowUuidsByIndex]);

  React.useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const gridItems = Array.from(
      grid.querySelectorAll<HTMLElement>("[data-node-grid-item='true']")
    );

    if (typeof IntersectionObserver === "undefined") {
      const firstRowUuids = rowUuidsByIndex[0] || [];
      activeRowItemsRef.current.set(0, new Set(firstRowUuids));
      enqueuePingStatsRow(0, firstRowUuids);

      return () => {
        activeRowItemsRef.current.delete(0);
        deactivatePingStatsRow(0);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const item = entry.target as HTMLElement;
          const rowIndex = Number(item.dataset.rowIndex);
          const uuid = item.dataset.nodeUuid;
          if (!uuid) return;
          if (!Number.isFinite(rowIndex)) return;
          markPingStatsRowItem(rowIndex, uuid, entry.isIntersecting);
        });
      },
      {
        root: null,
        rootMargin: PING_STATS_ROW_ROOT_MARGIN,
        threshold: 0.01,
      }
    );

    gridItems.forEach((item) => observer.observe(item));

    return () => {
      observer.disconnect();
      activeRowItemsRef.current.forEach((_rowItems, rowIndex) => {
        deactivatePingStatsRow(rowIndex);
      });
      activeRowItemsRef.current.clear();
    };
  }, [deactivatePingStatsRow, enqueuePingStatsRow, markPingStatsRowItem, rowUuidsByIndex]);

  return (
    <div
      ref={gridRef}
      className="grid gap-6 py-4 box-border w-full"
      style={{
        gridTemplateColumns: `repeat(auto-fill, minmax(${NODE_GRID_MIN_COL}px, 1fr))`,
      }}
    >
      {sortedNodes.map((node, index) => {
        const isOnline = onlineNodes.includes(node.uuid);
        const nodeData =
          liveData && liveData.data ? liveData.data[node.uuid] : undefined;
        const rowIndex = Math.floor(index / columns);

        return (
          <div
            key={node.uuid}
            data-node-grid-item="true"
            data-row-index={rowIndex}
            data-node-uuid={node.uuid}
            className="flex min-w-0"
          >
            <Node
              basic={node}
              live={nodeData}
              online={isOnline}
              pingStatsEnabled={pingStatsActiveNodes.has(node.uuid)}
            />
          </div>
        );
      })}
    </div>
  );
};
