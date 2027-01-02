import { useEffect, useRef, useState } from "react";
import Lightbox from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";

export type ImageViewerSlide = {
  alt?: string;
  src: string;
};

type ImageViewerProps = {
  alt: string;
  closeLabel: string;
  initialIndex?: number;
  open: boolean;
  slides?: readonly ImageViewerSlide[];
  src: string;
  viewerLabel: string;
  zoomInLabel: string;
  zoomOutLabel: string;
  previousLabel?: string;
  nextLabel?: string;
  images?: { url: string; alt: string }[];
  index?: number;
  onClose: () => void;
};

export const ImageViewer = ({
  alt,
  closeLabel,
  initialIndex = 0,
  open,
  slides,
  src,
  viewerLabel,
  zoomInLabel,
  zoomOutLabel,
  previousLabel,
  nextLabel,
  images,
  index,
  onClose,
}: ImageViewerProps) => {
  const resolvedSlides = (slides?.length ? slides : images?.length ? images.map((image) => ({ src: image.url, alt: image.alt })) : src ? [{ src, alt }] : []).map((slide) => ({
    src: slide.src,
    alt: slide.alt || viewerLabel,
    imageFit: "contain" as const,
  }));
  const [controlsVisible, setControlsVisible] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const hideTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!open) return;
    setCurrentIndex(index ?? initialIndex);
    const showControls = () => {
      setControlsVisible(true);
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 2500);
    };
    showControls();
    window.addEventListener("mousemove", showControls);
    window.addEventListener("touchstart", showControls, { passive: true });
    return () => {
      window.removeEventListener("mousemove", showControls);
      window.removeEventListener("touchstart", showControls);
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    };
  }, [open, index, initialIndex]);
  if (!open || resolvedSlides.length === 0) return null;

  const hasMultiple = resolvedSlides.length > 1;
  const safeIndex = Math.max(0, Math.min(resolvedSlides.length - 1, index ?? initialIndex));

  return (
    <Lightbox
      className={"edgeever-image-viewer" + (controlsVisible ? "" : " is-controls-hidden")}
      open
      close={onClose}
      index={Math.max(0, Math.min(resolvedSlides.length - 1, currentIndex))}
      on={{ view: ({ index: nextIndex }) => setCurrentIndex(nextIndex) }}
      slides={resolvedSlides}
      plugins={[Zoom]}
      labels={{
        Close: closeLabel,
        "Photo gallery": viewerLabel,
        "Zoom in": zoomInLabel,
        "Zoom out": zoomOutLabel,
        Previous:  previousLabel,
          Next: nextLabel,
      }}
      toolbar={{ buttons: ["zoom", "close"] }}
      carousel={{ finite: !hasMultiple, padding: 24, imageFit: "contain" }}
      controller={{
        closeOnBackdropClick: true,
        closeOnPullDown: false,
        closeOnPullUp: false,
        disableSwipeNavigation: !hasMultiple,
      }}
      zoom={{
        maxZoomPixelRatio: 6,
        zoomInMultiplier: 1.5,
        keyboardMoveDistance: 80,
        pinchZoomV4: true,
        scrollToZoom: true,
      }}
      animation={{ fade: 160, zoom: 180 }}
      render={hasMultiple ? undefined : {
        buttonPrev: () => null,
        buttonNext: () => null,
      }}
    />
  );
};
