"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTheme } from "@/contexts/ThemeContext";
import { useAnimatedNumber } from "@/hooks/useAnimatedNumber";
import CircleChart from "./CircleChart";
import { Progress } from "@/components/ui/progress";

interface AdaptiveChartProps {
  value: number; // 0-100
  label: string;
  subLabel?: string;
  color?: string;
  compact?: boolean; // Compact mode for table views
  animate?: boolean;
  hoverDetails?: React.ReactNode;
}

export default function AdaptiveChart({
  value,
  label,
  subLabel,
  color,
  compact = false,
  animate = false,
  hoverDetails,
}: AdaptiveChartProps) {
  const { themeConfig } = useTheme();
  const chartValue = Math.min(Math.max(value, 0), 100);
  const isCircle =
    themeConfig.graphDesign !== "minimal" &&
    themeConfig.graphDesign !== "progress" &&
    themeConfig.graphDesign !== "bar";
  const shouldAnimateVisual = animate && themeConfig.graphDesign !== "minimal" && !isCircle;
  const animatedValue = useAnimatedNumber(chartValue, { enabled: shouldAnimateVisual });
  const visualValue = Math.min(Math.max(animatedValue, 0), 100);

  const triggerRef = useRef<HTMLDivElement | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ left: number; top: number } | null>(null);

  const updateTooltipPos = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const clampedLeft = Math.max(120, Math.min(window.innerWidth - 120, centerX));
    setTooltipPos({
      left: clampedLeft,
      top: rect.top - 8,
    });
  }, []);

  const lastPointerTypeRef = useRef<string>("mouse");
  const isOpen = tooltipPos !== null;

  useEffect(() => {
    if (!isOpen) return;
    const close = () => setTooltipPos(null);
    // Tap outside closes the tooltip on touch devices
    const handleOutside = (e: PointerEvent) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
        close();
      }
    };
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close, { passive: true });
    document.addEventListener("pointerdown", handleOutside);
    return () => {
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
      document.removeEventListener("pointerdown", handleOutside);
    };
  }, [isOpen]);

  const getColorClass = (val: number) => {
    const isHigh = val >= 80;
    const isMid = val >= 60;

    switch (themeConfig.colorTheme) {
      case "ocean":
        return isHigh ? "text-blue-600" : isMid ? "text-cyan-600" : "text-cyan-500";
      case "sunset":
        return isHigh ? "text-pink-500" : isMid ? "text-orange-500" : "text-orange-400";
      case "forest":
        return isHigh ? "text-emerald-600" : isMid ? "text-green-500" : "text-green-400";
      case "midnight":
        return isHigh ? "text-purple-700" : isMid ? "text-indigo-600" : "text-indigo-500";
      case "rose":
        return isHigh ? "text-rose-600" : isMid ? "text-pink-500" : "text-pink-400";
      case "matcha":
        return isHigh ? "text-amber-600" : isMid ? "text-lime-600" : "text-lime-500";
      case "aurora":
        return isHigh ? "text-sky-600" : isMid ? "text-teal-600" : "text-teal-400";
      case "amber":
        return isHigh ? "text-red-600" : isMid ? "text-orange-600" : "text-amber-500";
      default:
        return isHigh ? "text-purple-600" : isMid ? "text-blue-500" : "text-blue-400";
    }
  };

  const getBarColorClass = (val: number) => {
    const isHigh = val >= 80;
    const isMid = val >= 60;

    switch (themeConfig.colorTheme) {
      case "ocean":
        return isHigh ? "bg-blue-600" : isMid ? "bg-cyan-600" : "bg-cyan-500";
      case "sunset":
        return isHigh ? "bg-pink-500" : isMid ? "bg-orange-500" : "bg-orange-400";
      case "forest":
        return isHigh ? "bg-emerald-600" : isMid ? "bg-green-500" : "bg-green-400";
      case "midnight":
        return isHigh ? "bg-purple-700" : isMid ? "bg-indigo-600" : "bg-indigo-500";
      case "rose":
        return isHigh ? "bg-rose-600" : isMid ? "bg-pink-500" : "bg-pink-400";
      case "matcha":
        return isHigh ? "bg-amber-600" : isMid ? "bg-lime-600" : "bg-lime-500";
      case "aurora":
        return isHigh ? "bg-sky-600" : isMid ? "bg-teal-600" : "bg-teal-400";
      case "amber":
        return isHigh ? "bg-red-600" : isMid ? "bg-orange-600" : "bg-amber-500";
      default:
        return isHigh ? "bg-purple-600" : isMid ? "bg-blue-500" : "bg-blue-400";
    }
  };

  let inner: React.ReactNode;

  if (themeConfig.graphDesign === "minimal") {
    if (compact) {
      inner = (
        <div className="flex items-center justify-center">
          <div className={`text-sm font-bold tabular-nums ${getColorClass(chartValue)}`}>
            {Math.round(chartValue)}%
          </div>
        </div>
      );
    } else {
      inner = (
        <div className="flex flex-col items-center justify-center p-1.5 min-w-0 w-full">
          <div className={`text-2xl font-bold tabular-nums ${getColorClass(chartValue)}`}>
            {Math.round(chartValue)}%
          </div>
          <div className="text-center mt-1 w-full min-w-0">
            <div className="text-xs font-semibold text-foreground/90 truncate">{label}</div>
            {subLabel && (
              <div className="text-[10.5px] font-mono tabular-nums tracking-tight text-foreground/70 dark:text-muted-foreground mt-0.5 whitespace-nowrap">
                {subLabel}
              </div>
            )}
          </div>
        </div>
      );
    }
  } else if (themeConfig.graphDesign === "progress") {
    if (compact) {
      inner = (
        <div className="flex items-center justify-center">
          <div className="w-[50px] space-y-1">
            <Progress value={visualValue} className="h-1.5" />
            <div className={`text-[10px] font-bold tabular-nums text-center ${getColorClass(chartValue)}`}>
              {Math.round(chartValue)}%
            </div>
          </div>
        </div>
      );
    } else {
      inner = (
        <div className="flex flex-col items-center justify-center p-1.5 min-w-0 w-full space-y-2">
          <div className="text-center w-full min-w-0">
            <div className="text-xs font-semibold text-foreground/90 truncate">{label}</div>
            {subLabel && (
              <div className="text-[10.5px] font-mono tabular-nums tracking-tight text-foreground/70 dark:text-muted-foreground whitespace-nowrap">
                {subLabel}
              </div>
            )}
          </div>
          <div className="w-full max-w-[80px] space-y-1">
            <Progress value={visualValue} className="h-2" />
            <div className={`text-sm font-bold tabular-nums text-center ${getColorClass(chartValue)}`}>
              {Math.round(chartValue)}%
            </div>
          </div>
        </div>
      );
    }
  } else if (themeConfig.graphDesign === "bar") {
    if (compact) {
      inner = (
        <div className="flex items-center justify-center">
          <div className="h-[40px] w-[30px] flex flex-col justify-end items-center">
            <div className="w-full flex flex-col justify-end items-center h-full relative">
              <div
                className={`w-full rounded-t-lg origin-bottom ${getBarColorClass(visualValue)}`}
                style={{ transform: `scaleY(${visualValue / 100})`, height: "100%" }}
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <span
                  className={`text-[9px] font-bold tabular-nums drop-shadow-lg ${
                    chartValue >= 30 ? "text-white" : "text-foreground"
                  }`}
                >
                  {Math.round(chartValue)}%
                </span>
              </div>
            </div>
            <div className="w-full h-0.5 bg-border mt-0.5" />
          </div>
        </div>
      );
    } else {
      inner = (
        <div className="flex flex-col items-center justify-center p-1.5 min-w-0 w-full">
          <div className="h-[88px] w-[60px] flex flex-col justify-end items-center">
            <div className="w-full flex flex-col justify-end items-center h-full relative">
              <div
                className={`w-full rounded-t-lg origin-bottom ${getBarColorClass(visualValue)}`}
                style={{ transform: `scaleY(${visualValue / 100})`, height: "100%" }}
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <span
                  className={`text-xs font-bold tabular-nums drop-shadow-lg ${
                    chartValue >= 30 ? "text-white" : "text-foreground"
                  }`}
                >
                  {Math.round(chartValue)}%
                </span>
              </div>
            </div>
            <div className="w-full h-0.5 bg-border mt-1" />
          </div>
          <div className="text-center mt-2 w-full min-w-0">
            <div className="text-xs font-semibold text-foreground/90 truncate">{label}</div>
            {subLabel && (
              <div className="text-[10.5px] font-mono tabular-nums tracking-tight text-foreground/70 dark:text-muted-foreground mt-0.5 whitespace-nowrap">
                {subLabel}
              </div>
            )}
          </div>
        </div>
      );
    }
  } else {
    inner = (
      <CircleChart
        value={chartValue}
        label={label}
        subLabel={subLabel}
        color={color}
        compact={compact}
        displayValue={visualValue}
        animationDuration={animate ? 800 : 0}
      />
    );
  }

  if (!hoverDetails) {
    return <>{inner}</>;
  }

  return (
    <div
      ref={triggerRef}
      className="min-w-0 w-full rounded-lg transition-colors hover:bg-muted/25 cursor-default"
      onPointerDown={(e) => {
        lastPointerTypeRef.current = e.pointerType;
      }}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") updateTooltipPos();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setTooltipPos(null);
      }}
      onClick={() => {
        // Touch / pen: tap toggles (mouse uses hover instead)
        if (lastPointerTypeRef.current === "mouse") return;
        if (isOpen) setTooltipPos(null);
        else updateTooltipPos();
      }}
    >
      {inner}
      {tooltipPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{
              position: "fixed",
              left: tooltipPos.left,
              top: tooltipPos.top,
              transform: "translate(-50%, -100%)",
              zIndex: 80,
            }}
            className="pointer-events-none max-w-[230px] rounded-lg border border-border/80 bg-popover/95 px-2.5 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur-md"
          >
            {hoverDetails}
          </div>,
          document.body
        )}
    </div>
  );
}
