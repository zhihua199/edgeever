import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { cn } from "@/lib/utils";

const MIN_THUMB_HEIGHT_PX = 40;

type ScrollbarMetrics = {
  offsetTop: number;
  thumbHeight: number;
  thumbTop: number;
  scrollable: boolean;
};

const EMPTY_METRICS: ScrollbarMetrics = {
  offsetTop: 0,
  thumbHeight: MIN_THUMB_HEIGHT_PX,
  thumbTop: 0,
  scrollable: false,
};

/**
 * Mobile-only draggable scrollbar thumb for the memo list.
 *
 * The track itself never receives touches (pointer-events-none); only the
 * 24px-wide thumb hit area does, so list content stays tappable. Dragging
 * maps the thumb position proportionally onto the list's scrollTop.
 * Desktop (>=1024px) keeps the native scrollbar and never renders this.
 */
export const MemoListMobileScrollbar = ({
  scrollElement,
  active,
}: {
  scrollElement: HTMLDivElement | null;
  /** False while another mobile pane is shown and the list is kept mounted invisibly. */
  active: boolean;
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startY: number;
    startThumbTop: number;
    thumbHeight: number;
    trackHeight: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [metrics, setMetrics] = useState<ScrollbarMetrics>(EMPTY_METRICS);

  const updateMetrics = useCallback(() => {
    const track = trackRef.current;
    if (!scrollElement || !track) return;
    const maxScrollTop = scrollElement.scrollHeight - scrollElement.clientHeight;
    const trackHeight = track.clientHeight;
    if (maxScrollTop <= 1 || trackHeight <= 0 || scrollElement.scrollHeight <= 0) {
      setMetrics((previous) =>
        previous.scrollable || previous.offsetTop !== scrollElement.offsetTop
          ? { ...EMPTY_METRICS, offsetTop: scrollElement.offsetTop }
          : previous,
      );
      return;
    }
    const thumbHeight = Math.min(
      trackHeight,
      Math.max(
        MIN_THUMB_HEIGHT_PX,
        (scrollElement.clientHeight / scrollElement.scrollHeight) * trackHeight,
      ),
    );
    const thumbTop =
      (scrollElement.scrollTop / maxScrollTop) * (trackHeight - thumbHeight);
    setMetrics({
      offsetTop: scrollElement.offsetTop,
      thumbHeight,
      thumbTop,
      scrollable: true,
    });
  }, [scrollElement]);

  useEffect(() => {
    if (!scrollElement) return;
    updateMetrics();
    const frame = requestAnimationFrame(updateMetrics);
    scrollElement.addEventListener("scroll", updateMetrics, { passive: true });
    window.addEventListener("resize", updateMetrics);
    const resizeObserver =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateMetrics);
    resizeObserver?.observe(scrollElement);
    if (trackRef.current) resizeObserver?.observe(trackRef.current);
    const observeChildren = () => {
      Array.from(scrollElement.children).forEach((child) =>
        resizeObserver?.observe(child),
      );
    };
    observeChildren();
    const mutationObserver =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver(() => {
            observeChildren();
            updateMetrics();
          });
    mutationObserver?.observe(scrollElement, { childList: true });
    return () => {
      cancelAnimationFrame(frame);
      scrollElement.removeEventListener("scroll", updateMetrics);
      window.removeEventListener("resize", updateMetrics);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [scrollElement, updateMetrics]);

  useEffect(() => {
    if (active) updateMetrics();
  }, [active, updateMetrics]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!scrollElement || !track || !active) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startThumbTop: metrics.thumbTop,
      thumbHeight: metrics.thumbHeight,
      trackHeight: track.clientHeight,
    };
    setDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!scrollElement || !drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    const maxThumbTop = Math.max(0, drag.trackHeight - drag.thumbHeight);
    if (maxThumbTop <= 0) return;
    const nextThumbTop = Math.min(
      maxThumbTop,
      Math.max(0, drag.startThumbTop + (event.clientY - drag.startY)),
    );
    const maxScrollTop = scrollElement.scrollHeight - scrollElement.clientHeight;
    scrollElement.scrollTop = (nextThumbTop / maxThumbTop) * maxScrollTop;
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    updateMetrics();
  };

  return (
    <div
      ref={trackRef}
      className="pointer-events-none absolute right-0 z-30 w-6 lg:hidden"
      style={{
        top: metrics.offsetTop + 4,
        bottom: "calc(7rem + env(safe-area-inset-bottom))",
      }}
    >
      {active && metrics.scrollable ? (
        <div
          role="scrollbar"
          aria-label="快速滚动笔记列表"
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(
            metrics.thumbHeight > 0 && trackRef.current
              ? (metrics.thumbTop /
                  Math.max(1, trackRef.current.clientHeight - metrics.thumbHeight)) *
                  100
              : 0,
          )}
          className="pointer-events-auto absolute right-0 top-0 flex w-6 touch-none select-none justify-end"
          style={{
            height: metrics.thumbHeight,
            transform: `translateY(${metrics.thumbTop}px)`,
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onContextMenu={(event) => event.preventDefault()}
        >
          <div
            className={cn(
              "mr-1 h-full rounded-full transition-[width,background-color] duration-150",
              dragging
                ? "w-2 bg-slate-500/80 dark:bg-slate-300/80"
                : "w-1 bg-slate-400/50 dark:bg-slate-400/40",
            )}
          />
        </div>
      ) : null}
    </div>
  );
};
