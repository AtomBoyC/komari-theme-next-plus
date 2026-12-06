import React, { useState, useMemo, useRef, useEffect, Suspense } from "react";
import {
  Search,
  Grid3X3,
  Table2,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Check,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNodeViewMode } from "@/hooks/useNodeViewMode";
import type { NodeBasicInfo } from "@/contexts/NodeListContext";
import type { LiveData } from "../types/LiveData";
import { NodeGrid } from "./Node";
const NodeTable = React.lazy(() => import("./NodeTable"));
import { isRegionMatch } from "@/utils/regionHelper";
import { resolveExpireTimestamp } from "@/utils/unitHelper";
import "./NodeDisplay.css";
import { useTheme } from "@/contexts/ThemeContext";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface NodeDisplayProps {
  nodes: NodeBasicInfo[];
  liveData: LiveData;
}

type NodeSortField =
  | "default"
  | "uptime"
  | "speed"
  | "traffic"
  | "expiry"
  | "price"
  | "name";

type NodeSortOrder = "asc" | "desc";

const DEFAULT_DIRECTION_BY_FIELD: Record<Exclude<NodeSortField, "default">, NodeSortOrder> = {
  uptime: "desc",
  speed: "desc",
  traffic: "desc",
  expiry: "asc",
  price: "desc",
  name: "asc",
};

const LIVE_SORT_REFRESH_MS = 30_000;

/**
 * Price sort key based on monthly-equivalent cost (currency is NOT converted).
 * group 0: recurring or free (value = price * 30 / billing_cycle, free = 0)
 * group 1: one-time purchase (value = raw price)
 * group 2: no price set
 */
function getPriceSortRank(node: NodeBasicInfo): { group: number; value: number } {
  if (node.price === -1) return { group: 0, value: 0 };
  if (!node.price || node.price <= 0) return { group: 2, value: 0 };
  if (node.billing_cycle > 0) {
    return { group: 0, value: (node.price * 30) / node.billing_cycle };
  }
  return { group: 1, value: node.price };
}

const NodeDisplay: React.FC<NodeDisplayProps> = ({ nodes, liveData }) => {
  const [t] = useTranslation();
  const [viewMode, setViewMode] = useNodeViewMode();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGroup, setSelectedGroup] = useLocalStorage<string>(
    "nodeSelectedGroup",
    "all"
  );
  const [sortField, setSortField] = useLocalStorage<NodeSortField>(
    "nodeGridSortField",
    "default"
  );
  const [sortOrder, setSortOrder] = useLocalStorage<NodeSortOrder>(
    "nodeGridSortOrder",
    "desc"
  );
  const searchRef = useRef<HTMLInputElement>(null);
  const { guestDisplay, isThemeLoaded } = useTheme();

  // Reset selected group if it no longer exists
  const groups = useMemo(() => {
    const groupSet = new Set<string>();
    nodes.forEach((node) => {
      if (node.group && node.group.trim()) {
        groupSet.add(node.group);
      }
    });
    return Array.from(groupSet).sort();
  }, [nodes]);

  useEffect(() => {
    if (selectedGroup !== "all" && groups.length > 0 && !groups.includes(selectedGroup)) {
      setSelectedGroup("all");
    }
  }, [groups, selectedGroup, setSelectedGroup]);

  const showGroupSelector = groups.length >= 1;

  // Keyboard shortcuts: '/' focuses search (when not typing in an input), Escape clears search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "/" && !isEditable && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "Escape" && searchTerm) {
        setSearchTerm("");
        searchRef.current?.blur();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [searchTerm]);

  // Effective sort field: fall back to default if billing info is hidden (e.g. privacy mode)
  const effectiveSortField: NodeSortField = useMemo(() => {
    if (sortField === "price" && !guestDisplay.showPrice) return "default";
    if (sortField === "expiry" && !guestDisplay.showExpiredAt) return "default";
    return sortField;
  }, [sortField, guestDisplay.showPrice, guestDisplay.showExpiredAt]);

  const sortOptions = useMemo(() => {
    const base: Array<{ value: NodeSortField; label: string }> = [
      { value: "default", label: t("sort.default", { defaultValue: "默认权重" }) },
      { value: "uptime", label: t("sort.uptime", { defaultValue: "运行时长" }) },
      { value: "speed", label: t("sort.speed", { defaultValue: "实时网速" }) },
      { value: "traffic", label: t("sort.traffic", { defaultValue: "累计总流量" }) },
    ];
    if (guestDisplay.showExpiredAt) {
      base.push({ value: "expiry", label: t("sort.expiry", { defaultValue: "剩余到期时间" }) });
    }
    if (guestDisplay.showPrice) {
      base.push({ value: "price", label: t("sort.price", { defaultValue: "月均价格" }) });
    }
    base.push({ value: "name", label: t("sort.name", { defaultValue: "节点名称" }) });
    return base;
  }, [guestDisplay.showExpiredAt, guestDisplay.showPrice, t]);

  const activeSortLabel =
    sortOptions.find((o) => o.value === effectiveSortField)?.label ??
    t("sort.default", { defaultValue: "默认权重" });

  // Filter nodes
  const filteredNodes = useMemo(() => {
    let result = nodes;

    if (selectedGroup !== "all") {
      result = result.filter((node) => node.group === selectedGroup);
    }

    if (!searchTerm.trim()) return result;

    const term = searchTerm.toLowerCase().trim();
    return result.filter((node) => {
      const basicMatch =
        node.name.toLowerCase().includes(term) ||
        node.os.toLowerCase().includes(term) ||
        node.arch.toLowerCase().includes(term);

      const regionMatch = isRegionMatch(node.region, term);

      const priceMatch =
        guestDisplay.showPrice &&
        !isNaN(Number(term)) &&
        node.price.toString().includes(term);

      const isOnline = liveData?.online?.includes(node.uuid) || false;
      const statusMatch =
        ((term === "online" || term === "在线") && isOnline) ||
        ((term === "offline" || term === "离线") && !isOnline);

      return basicMatch || regionMatch || priceMatch || statusMatch;
    });
  }, [nodes, searchTerm, liveData?.online, selectedGroup, guestDisplay.showPrice]);

  // Sort filtered nodes for Grid view (and initial order)
  // Live-data-driven sorts (uptime / speed / traffic) use a snapshot refreshed every 30s,
  // so cards don't jump around on every 2s poll.
  const liveDataRef = useRef(liveData?.data);
  liveDataRef.current = liveData?.data;
  const [liveSnapshot, setLiveSnapshot] = useState<LiveData["data"]>(
    () => liveData?.data ?? {}
  );
  const isLiveSort =
    effectiveSortField === "uptime" ||
    effectiveSortField === "speed" ||
    effectiveSortField === "traffic";

  useEffect(() => {
    if (!isLiveSort) return;
    setLiveSnapshot(liveDataRef.current ?? {});
    const timer = window.setInterval(() => {
      setLiveSnapshot(liveDataRef.current ?? {});
    }, LIVE_SORT_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [isLiveSort, sortOrder]);

  // First live data may arrive after mount: fill an empty snapshot immediately
  const hasLiveData = Object.keys(liveData?.data ?? {}).length > 0;
  const snapshotEmpty = Object.keys(liveSnapshot).length === 0;
  useEffect(() => {
    if (isLiveSort && snapshotEmpty && hasLiveData) {
      setLiveSnapshot(liveDataRef.current ?? {});
    }
  }, [isLiveSort, snapshotEmpty, hasLiveData]);

  // Stable online set: only changes when membership actually changes
  const onlineKey = useMemo(
    () => [...(liveData?.online ?? [])].sort().join("|"),
    [liveData?.online]
  );

  const sortedNodes = useMemo(() => {
    const onlineSet = new Set(onlineKey ? onlineKey.split("|") : []);
    const dataMap = liveSnapshot;

    return [...filteredNodes].sort((a, b) => {
      const aOnline = onlineSet.has(a.uuid);
      const bOnline = onlineSet.has(b.uuid);

      if (effectiveSortField === "default") {
        if (aOnline !== bOnline) return aOnline ? -1 : 1;
        return a.weight - b.weight;
      }

      const dir = sortOrder === "asc" ? 1 : -1;
      const aLive = dataMap[a.uuid];
      const bLive = dataMap[b.uuid];

      switch (effectiveSortField) {
        case "name": {
          const cmp = a.name.localeCompare(b.name, undefined, { numeric: true });
          if (cmp !== 0) return cmp * dir;
          break;
        }
        case "uptime": {
          if (aOnline !== bOnline) return aOnline ? -1 : 1;
          const diff = (aLive?.uptime ?? 0) - (bLive?.uptime ?? 0);
          if (diff !== 0) return diff * dir;
          break;
        }
        case "speed": {
          if (aOnline !== bOnline) return aOnline ? -1 : 1;
          const aSpeed = (aLive?.network?.up ?? 0) + (aLive?.network?.down ?? 0);
          const bSpeed = (bLive?.network?.up ?? 0) + (bLive?.network?.down ?? 0);
          const diff = aSpeed - bSpeed;
          if (diff !== 0) return diff * dir;
          break;
        }
        case "traffic": {
          const aTraffic =
            (aLive?.network?.totalUp ?? 0) + (aLive?.network?.totalDown ?? 0);
          const bTraffic =
            (bLive?.network?.totalUp ?? 0) + (bLive?.network?.totalDown ?? 0);
          const diff = aTraffic - bTraffic;
          if (diff !== 0) return diff * dir;
          break;
        }
        case "expiry": {
          const aExp = resolveExpireTimestamp(a.expired_at);
          const bExp = resolveExpireTimestamp(b.expired_at);
          // Nodes without expiry (long-term) always stay at the bottom regardless of asc/desc
          if (aExp === null && bExp === null) break;
          if (aExp === null) return 1;
          if (bExp === null) return -1;
          const diff = aExp - bExp;
          if (diff !== 0) return diff * dir;
          break;
        }
        case "price": {
          // Group order is fixed regardless of direction:
          // recurring/free (by monthly equivalent) -> one-time (by raw price) -> no price
          const aRank = getPriceSortRank(a);
          const bRank = getPriceSortRank(b);
          if (aRank.group !== bRank.group) return aRank.group - bRank.group;
          if (aRank.group === 2) break;
          const diff = aRank.value - bRank.value;
          if (diff !== 0) return diff * dir;
          break;
        }
      }

      if (aOnline !== bOnline) return aOnline ? -1 : 1;
      return a.weight - b.weight;
    });
  }, [filteredNodes, onlineKey, liveSnapshot, effectiveSortField, sortOrder]);

  const handleSelectSortField = (field: NodeSortField) => {
    if (field === "default") {
      setSortField("default");
      return;
    }
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder(DEFAULT_DIRECTION_BY_FIELD[field]);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Control Bar */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
        {/* Search Box */}
        <div className="relative flex-1 max-w-lg group">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
          <Input
            ref={searchRef}
            placeholder={t("search.placeholder", {
              defaultValue: "Search nodes... (Press '/' to focus)",
            })}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 pr-10 h-11 bg-card border-none shadow-sm focus-visible:ring-2 focus-visible:ring-primary/20 transition-all"
          />
          {searchTerm && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 hover:bg-transparent"
              onClick={() => {
                setSearchTerm("");
                searchRef.current?.focus();
              }}
            >
              <X className="h-4 w-4 text-muted-foreground hover:text-foreground" />
            </Button>
          )}
        </div>

        {/* Sort Control & View Mode Switcher */}
        <div className="flex items-center justify-between sm:justify-end gap-2.5">
          {/* Grid / Node Sort Control */}
          <div className="flex items-center bg-muted/50 p-1 rounded-lg border shadow-sm">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(
                    "h-8 gap-1.5 px-2.5 text-xs font-medium",
                    effectiveSortField !== "default" && "bg-card text-foreground shadow-sm"
                  )}
                >
                  <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>{activeSortLabel}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                  {t("sort.label", { defaultValue: "节点排序方式" })}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {sortOptions.map((opt) => {
                  const isSelected = effectiveSortField === opt.value;
                  return (
                    <DropdownMenuItem
                      key={opt.value}
                      onClick={() => handleSelectSortField(opt.value)}
                      className="flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span>{opt.label}</span>
                      {isSelected && (
                        <span className="flex items-center gap-1 text-primary">
                          {opt.value !== "default" &&
                            (sortOrder === "asc" ? (
                              <ArrowUp className="h-3 w-3" />
                            ) : (
                              <ArrowDown className="h-3 w-3" />
                            ))}
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>

            {effectiveSortField !== "default" && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-7 ml-0.5 text-muted-foreground hover:text-foreground"
                onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
                title={
                  sortOrder === "asc"
                    ? t("sort.asc", { defaultValue: "当前升序，点击切换为降序" })
                    : t("sort.desc", { defaultValue: "当前降序，点击切换为升序" })
                }
              >
                {sortOrder === "asc" ? (
                  <ArrowUp className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDown className="h-3.5 w-3.5" />
                )}
              </Button>
            )}
          </div>

          {/* Grid / Table View Switcher */}
          <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg border shadow-sm">
            <Button
              variant={viewMode === "grid" ? "secondary" : "ghost"}
              size="sm"
              className={cn("h-8 gap-2 px-3", viewMode === "grid" && "bg-card shadow-sm")}
              onClick={() => setViewMode("grid")}
            >
              <Grid3X3 className="h-4 w-4" />
              <span className="hidden sm:inline">
                {t("nodeDisplay.grid", { defaultValue: "Grid" })}
              </span>
            </Button>
            <Button
              variant={viewMode === "table" ? "secondary" : "ghost"}
              size="sm"
              className={cn("h-8 gap-2 px-3", viewMode === "table" && "bg-card shadow-sm")}
              onClick={() => setViewMode("table")}
            >
              <Table2 className="h-4 w-4" />
              <span className="hidden sm:inline">
                {t("nodeDisplay.table", { defaultValue: "Table" })}
              </span>
            </Button>
          </div>
        </div>
      </div>

      {/* Group Selector & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {showGroupSelector && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <Tabs value={selectedGroup} onValueChange={setSelectedGroup} className="w-auto">
              <TabsList className="h-10 bg-muted/50 p-1 border">
                <TabsTrigger value="all" className="px-4">
                  {t("common.all", { defaultValue: "All" })}
                </TabsTrigger>
                {groups.map((group) => (
                  <TabsTrigger key={group} value={group} className="px-4">
                    {group}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        )}

        {/* Results Stats */}
        <div className="flex items-center gap-2 px-1">
          <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
          {searchTerm.trim() ? (
            <span className="text-sm font-medium text-muted-foreground">
              {t("search.results", {
                count: filteredNodes.length,
                total:
                  selectedGroup === "all"
                    ? nodes.length
                    : nodes.filter((n) => n.group === selectedGroup).length,
                defaultValue: `Found ${filteredNodes.length} nodes`,
              })}
            </span>
          ) : (
            <span className="text-sm font-medium text-muted-foreground">
              {selectedGroup === "all"
                ? t("nodeCard.totalNodes", {
                    total: nodes.length,
                    online: liveData?.online?.length || 0,
                    defaultValue: `${liveData?.online?.length || 0} Online / ${nodes.length} Total`,
                  })
                : t("nodeCard.groupNodes", {
                    group: selectedGroup,
                    total: filteredNodes.length,
                    online: filteredNodes.filter((n) =>
                      liveData?.online?.includes(n.uuid)
                    ).length,
                    defaultValue: `${
                      filteredNodes.filter((n) => liveData?.online?.includes(n.uuid)).length
                    } Online in ${selectedGroup}`,
                  })}
            </span>
          )}
        </div>
      </div>

      {/* Node Display Area */}
      {sortedNodes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 bg-muted/20 rounded-lg border border-dashed">
          <span className="text-lg text-muted-foreground mb-2">
            {searchTerm.trim()
              ? t("search.no_results", { defaultValue: "No matching nodes found" })
              : t("nodes.empty", { defaultValue: "No node data" })}
          </span>
          {searchTerm.trim() && (
            <span className="text-sm text-muted-foreground">
              {t("search.try_different", {
                defaultValue: "Try different keywords",
              })}
            </span>
          )}
        </div>
      ) : (
        <>
          {viewMode === "grid" ? (
            isThemeLoaded ? (
              <NodeGrid nodes={sortedNodes} liveData={liveData} preserveOrder />
            ) : (
              <div className="py-4 w-full min-h-[200px]" />
            )
          ) : (
            <Suspense
              fallback={<div className="p-4 text-center">Loading table...</div>}
            >
              <NodeTable nodes={sortedNodes} liveData={liveData} />
            </Suspense>
          )}
        </>
      )}
    </div>
  );
};

export default NodeDisplay;
