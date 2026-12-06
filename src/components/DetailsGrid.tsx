import { useTranslation } from "react-i18next";
import { useNodeList } from "@/contexts/NodeListContext";
import { useLiveData } from "@/contexts/LiveDataContext";
import { formatUptime } from "./Node";
import { formatBytes } from "@/utils/unitHelper";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type DetailsGridProps = {
  uuid: string;
  gap?: string;
};

const StatCard = ({
  title,
  value,
  subValue,
  progress,
  className,
  valueClassName = "text-lg font-bold break-all",
  subValueClassName = "text-xs text-muted-foreground break-all mt-0.5",
}: {
  title: string;
  value: React.ReactNode;
  subValue?: React.ReactNode;
  progress?: number;
  className?: string;
  valueClassName?: string;
  subValueClassName?: string;
}) => (
  <Card className={`shadow-sm min-w-0 ${className ?? ""}`}>
    <CardHeader className="p-4 pb-2">
      <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
    </CardHeader>
    <CardContent className="p-4 pt-0 min-w-0">
      <div className={valueClassName}>{value}</div>
      {subValue && <div className={subValueClassName}>{subValue}</div>}
      {typeof progress === "number" && Number.isFinite(progress) && (
        <div className="mt-2 h-1.5 w-full rounded-full bg-secondary overflow-hidden">
          <div
            className="h-full rounded-full bg-primary/80 transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
    </CardContent>
  </Card>
);

export const DetailsGrid = ({ uuid, gap }: DetailsGridProps) => {
  const { t } = useTranslation();
  const { nodeList } = useNodeList();
  const { live_data } = useLiveData();
  const node = nodeList?.find((n) => n.uuid === uuid);
  const data = live_data?.data.data[uuid ?? ""];

  const cpuUsage = data?.cpu?.usage ?? 0;
  const ramUsed = data?.ram?.used ?? 0;
  const ramTotal = node?.mem_total ?? 0;
  const ramPct = ramTotal > 0 ? (ramUsed / ramTotal) * 100 : 0;

  const swapUsed = data?.swap?.used ?? 0;
  const swapTotal = node?.swap_total ?? 0;
  const swapPct = swapTotal > 0 ? (swapUsed / swapTotal) * 100 : 0;

  const diskUsed = data?.disk?.used ?? 0;
  const diskTotal = node?.disk_total ?? 0;
  const diskPct = diskTotal > 0 ? (diskUsed / diskTotal) * 100 : 0;

  const loadText = data?.load
    ? `${data.load.load1.toFixed(2)} / ${data.load.load5.toFixed(2)} / ${data.load.load15.toFixed(2)}`
    : "-";

  return (
    <div className={`grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-${gap ?? "4"} w-full`}>
      {/* CPU */}
      <StatCard
        title="CPU"
        value={node?.cpu_name || "Unknown"}
        subValue={`${t("nodeCard.coresCount", {
          count: node?.cpu_cores ?? 0,
          defaultValue: `${node?.cpu_cores ?? 0} Cores`,
        })} · ${cpuUsage.toFixed(1)}% · ${t("nodeCard.load")}: ${loadText}`}
        progress={cpuUsage}
        className="col-span-2 md:col-span-3 lg:col-span-2"
      />

      {/* Architecture */}
      <StatCard title={t("nodeCard.arch")} value={node?.arch || "Unknown"} />

      {/* Virtualization */}
      <StatCard title={t("nodeCard.virtualization")} value={node?.virtualization || "Unknown"} />

      {/* GPU */}
      <StatCard
        title="GPU"
        value={node?.gpu_name || "Unknown"}
        className="col-span-2 md:col-span-3 lg:col-span-2"
      />

      {/* OS */}
      <StatCard
        title={t("nodeCard.os")}
        value={node?.os || "Unknown"}
        subValue={`${t("nodeCard.kernelVersion")}: ${node?.kernel_version || "Unknown"}`}
      />

      {/* Network Speed */}
      <StatCard
        title={t("nodeCard.networkSpeed")}
        value={
          <div className="flex flex-col gap-1 text-base font-mono tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
              ↑ {formatBytes(data?.network.up || 0)}/s
            </span>
            <span className="text-blue-600 dark:text-blue-400 whitespace-nowrap">
              ↓ {formatBytes(data?.network.down || 0)}/s
            </span>
          </div>
        }
      />

      {/* Total Traffic */}
      <StatCard
        title={t("nodeCard.totalTraffic")}
        value={
          <div className="flex flex-col gap-1 text-base font-mono tabular-nums">
            <span className="text-muted-foreground whitespace-nowrap">
              ↑ {formatBytes(data?.network.totalUp || 0)}
            </span>
            <span className="text-muted-foreground whitespace-nowrap">
              ↓ {formatBytes(data?.network.totalDown || 0)}
            </span>
          </div>
        }
      />

      {/* RAM (Used / Total + %) */}
      <StatCard
        title={t("nodeCard.ram")}
        value={`${formatBytes(ramUsed)} / ${formatBytes(ramTotal)}`}
        subValue={ramTotal > 0 ? `${ramPct.toFixed(1)}%` : undefined}
        progress={ramTotal > 0 ? ramPct : undefined}
        valueClassName="text-base font-bold font-mono tabular-nums break-words"
      />

      {/* Swap (Used / Total + %) */}
      <StatCard
        title={t("nodeCard.swap")}
        value={
          swapTotal > 0
            ? `${formatBytes(swapUsed)} / ${formatBytes(swapTotal)}`
            : t("nodeCard.swapDisabled", { defaultValue: "Disabled" })
        }
        subValue={swapTotal > 0 ? `${swapPct.toFixed(1)}%` : undefined}
        progress={swapTotal > 0 ? swapPct : undefined}
        valueClassName="text-base font-bold font-mono tabular-nums break-words"
      />

      {/* Disk (Used / Total + %) */}
      <StatCard
        title={t("nodeCard.disk")}
        value={`${formatBytes(diskUsed)} / ${formatBytes(diskTotal)}`}
        subValue={diskTotal > 0 ? `${diskPct.toFixed(1)}%` : undefined}
        progress={diskTotal > 0 ? diskPct : undefined}
        valueClassName="text-base font-bold font-mono tabular-nums break-words"
      />

      {/* Uptime */}
      <StatCard
        title={t("nodeCard.uptime")}
        value={data?.uptime ? formatUptime(data.uptime, t) : "-"}
        valueClassName="text-sm font-bold truncate"
      />

      {/* Last Updated */}
      <StatCard
        title={t("nodeCard.last_updated")}
        value={
          node?.updated_at
            ? new Date(data?.updated_at || node.updated_at).toLocaleString()
            : "-"
        }
        valueClassName="text-sm font-bold"
      />

      {/* Optional Public Remark */}
      {node?.public_remark && node.public_remark.trim() !== "" && (
        <StatCard
          title={t("common.remark")}
          value={node.public_remark}
          valueClassName="text-sm font-medium break-words"
          className="col-span-2 md:col-span-3 lg:col-span-4"
        />
      )}
    </div>
  );
};
