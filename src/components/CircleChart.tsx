"use client";

import React from "react";
import { useTheme } from "@/contexts/ThemeContext";

interface CircleChartProps {
  value: number; // 0-100
  label: string;
  subLabel?: string;
  color?: string; // Optional override
  compact?: boolean; // Compact mode for table views
  displayValue?: number; // Optional static text value when the arc is animated
  animationDuration?: number;
}

export default function CircleChart({
  value,
  label,
  subLabel,
  color,
  compact = false,
  displayValue,
  animationDuration = 800,
}: CircleChartProps) {
  const { themeConfig } = useTheme();

  const chartValue = Math.min(Math.max(value, 0), 100);
  const textValue = Math.min(Math.max(displayValue ?? value, 0), 100);

  const getThemeColor = () => {
    if (color) return color;

    switch (themeConfig.colorTheme) {
      case "ocean":
        return chartValue >= 80 ? "#0284c7" : chartValue >= 60 ? "#06b6d4" : "#22d3ee";
      case "sunset":
        return chartValue >= 80 ? "#ec4899" : chartValue >= 60 ? "#f97316" : "#fb923c";
      case "forest":
        return chartValue >= 80 ? "#059669" : chartValue >= 60 ? "#10b981" : "#4ade80";
      case "midnight":
        return chartValue >= 80 ? "#7c3aed" : chartValue >= 60 ? "#6366f1" : "#818cf8";
      case "rose":
        return chartValue >= 80 ? "#e11d48" : chartValue >= 60 ? "#ec4899" : "#f472b6";
      case "matcha":
        return chartValue >= 80 ? "#d97706" : chartValue >= 60 ? "#65a30d" : "#82dd2d";
      case "aurora":
        return chartValue >= 80 ? "#0284c7" : chartValue >= 60 ? "#0d9488" : "#2dd4bf";
      case "amber":
        return chartValue >= 80 ? "#dc2626" : chartValue >= 60 ? "#ea580c" : "#f59e0b";
      default:
        return chartValue >= 80 ? "#9333ea" : chartValue >= 60 ? "#3b82f6" : "#60a5fa";
    }
  };

  const fillColor = getThemeColor();

  const renderSVG = (radius: number, strokeWidth: number) => {
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (chartValue / 100) * circumference;

    const duration = animationDuration > 0 ? animationDuration : 0;
    const transitionStyle =
      duration > 0
        ? { transition: `stroke-dashoffset ${duration}ms ease-out, stroke ${duration}ms ease-out` }
        : {};

    return (
      <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90 overflow-visible">
        {/* Background Track */}
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="transparent"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted-foreground/15 dark:text-muted-foreground/20"
        />
        {/* Progress Arc */}
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="transparent"
          stroke={fillColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          style={transitionStyle}
        />
      </svg>
    );
  };

  if (compact) {
    return (
      <div className="flex items-center justify-center">
        <div className="h-[40px] w-[40px] relative">
          {renderSVG(36, 16)}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-[11px] font-bold tabular-nums text-foreground">
              {Math.round(textValue)}%
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-1.5 px-0 min-w-0 w-full">
      <div className="h-[88px] w-[88px] relative shrink-0">
        {renderSVG(40, 9)}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-base font-bold tabular-nums text-foreground drop-shadow-sm tracking-tight">
            {Math.round(textValue)}%
          </span>
        </div>
      </div>

      {/* Labels */}
      <div className="text-center mt-2 w-full min-w-0">
        <div className="text-xs font-semibold text-foreground/90 leading-tight truncate">{label}</div>
        {subLabel && (
          <div className="text-[10.5px] font-mono tabular-nums tracking-tight text-foreground/70 dark:text-muted-foreground mt-0.5 leading-tight whitespace-nowrap">
            {subLabel}
          </div>
        )}
      </div>
    </div>
  );
}
