"use client";

import React, { useMemo } from "react";

interface CadAnnotationOverlayProps {
  annotationsJson: any;
  naturalWidth?: number;
  naturalHeight?: number;
  className?: string;
}

export default function CadAnnotationOverlay({
  annotationsJson,
  naturalWidth = 1200,
  naturalHeight = 800,
  className = "absolute inset-0 w-full h-full pointer-events-none",
}: CadAnnotationOverlayProps) {
  const parsedData = useMemo(() => {
    if (!annotationsJson) return null;
    try {
      const data =
        typeof annotationsJson === "string"
          ? JSON.parse(annotationsJson)
          : annotationsJson;

      if (Array.isArray(data)) {
        return { items: data, width: naturalWidth, height: naturalHeight };
      }
      return {
        items: data.items || [],
        width: data.naturalWidth || naturalWidth,
        height: data.naturalHeight || naturalHeight,
      };
    } catch {
      return null;
    }
  }, [annotationsJson, naturalWidth, naturalHeight]);

  if (!parsedData || !parsedData.items || parsedData.items.length === 0) {
    return null;
  }

  const { items, width, height } = parsedData;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <marker
          id="cad-storefront-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#B77D78" />
        </marker>
        <marker
          id="cad-storefront-arrow-dark"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#262626" />
        </marker>
      </defs>

      {items.map((item: any) => {
        if (item.visible === false) return null;

        const x1 = (item.x1 ?? 0) * width;
        const y1 = (item.y1 ?? 0) * height;
        const x2 = (item.x2 ?? 0) * width;
        const y2 = (item.y2 ?? 0) * height;

        const strokeColor = item.strokeColor || "#262626";
        const strokeW = Math.max(1.5, (item.strokeWidth || 2) * (width / 1000));
        const isDashed = item.strokeDash === "dashed";

        switch (item.type) {
          case "line":
            return (
              <line
                key={item.id}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={strokeColor}
                strokeWidth={strokeW}
                strokeDasharray={isDashed ? "8 6" : undefined}
                strokeLinecap="round"
              />
            );

          case "arrow":
            return (
              <line
                key={item.id}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={strokeColor}
                strokeWidth={strokeW}
                strokeDasharray={isDashed ? "8 6" : undefined}
                strokeLinecap="round"
                markerEnd="url(#cad-storefront-arrow-dark)"
              />
            );

          case "dimension":
            return (
              <g key={item.id}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={strokeColor}
                  strokeWidth={strokeW}
                  strokeLinecap="square"
                />
                <circle cx={x1} cy={y1} r={strokeW * 1.5} fill={strokeColor} />
                <circle cx={x2} cy={y2} r={strokeW * 1.5} fill={strokeColor} />
                {item.text && (
                  <g transform={`translate(${(x1 + x2) / 2}, ${(y1 + y2) / 2})`}>
                    <rect
                      x="-35"
                      y="-12"
                      width="70"
                      height="24"
                      rx="4"
                      fill="#FFFFFF"
                      stroke={strokeColor}
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="4"
                      textAnchor="middle"
                      fontSize={Math.max(12, (item.fontSize || 13) * (width / 1000))}
                      fontWeight="600"
                      fill={strokeColor}
                    >
                      {item.text}
                    </text>
                  </g>
                )}
              </g>
            );

          case "callout":
            return (
              <g key={item.id}>
                <polyline
                  points={`${x1},${y1} ${(x1 + x2) / 2},${y1} ${x2},${y2}`}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={strokeW}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx={x1} cy={y1} r={strokeW * 2} fill={strokeColor} />
                {item.text && (
                  <g transform={`translate(${x2}, ${y2})`}>
                    <rect
                      x="0"
                      y="-16"
                      width={item.text.length * 8 + 24}
                      height="32"
                      rx="4"
                      fill="#FFFFFF"
                      stroke={strokeColor}
                      strokeWidth="1.5"
                    />
                    <text
                      x="12"
                      y="5"
                      fontSize={Math.max(12, (item.fontSize || 13) * (width / 1000))}
                      fontWeight="500"
                      fill={strokeColor}
                    >
                      {item.text}
                    </text>
                  </g>
                )}
              </g>
            );

          case "text":
            return (
              item.text && (
                <g key={item.id} transform={`translate(${x1}, ${y1})`}>
                  <rect
                    x="-4"
                    y="-18"
                    width={item.text.length * 8 + 12}
                    height="24"
                    rx="3"
                    fill="rgba(255, 255, 255, 0.9)"
                  />
                  <text
                    x="2"
                    y="-2"
                    fontSize={Math.max(13, (item.fontSize || 14) * (width / 1000))}
                    fontWeight="600"
                    fill={strokeColor}
                  >
                    {item.text}
                  </text>
                </g>
              )
            );

          case "rect":
            return (
              <rect
                key={item.id}
                x={Math.min(x1, x2)}
                y={Math.min(y1, y2)}
                width={Math.abs(x2 - x1)}
                height={Math.abs(y2 - y1)}
                fill="rgba(183, 125, 120, 0.08)"
                stroke={strokeColor}
                strokeWidth={strokeW}
                strokeDasharray={isDashed ? "6 6" : undefined}
                rx="4"
              />
            );

          default:
            return null;
        }
      })}
    </svg>
  );
}
