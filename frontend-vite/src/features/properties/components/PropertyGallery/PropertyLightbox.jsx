// Full-screen photo viewer. The photo area has a fixed size, so a slow photo never changes the layout.
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Play, X } from "lucide-react";
import "./PropertyLightbox.css";
import { getOptimizedImageUrl, handleImageError } from "../../../../utils/propertyHelpers";

const SWIPE_DISTANCE = 50;

const isVideo = (url) => /\.(mp4|webm|mov)($|\?)/i.test(url) || url.includes("/video/upload/");
const fullSize = (url) => getOptimizedImageUrl(url, { width: 1920, crop: "limit" });

const PropertyLightbox = ({ media, initialIndex, onClose }) => {
  // direction picks the slide animation; leaving is the photo sliding out
  const [{ index, direction, leaving }, setView] = useState({ index: initialIndex, direction: "open", leaving: null });
  const [loaded, setLoaded] = useState({});
  const [closing, setClosing] = useState(false);
  const dialogRef = useRef(null);
  const openerRef = useRef(null);
  const activeThumbRef = useRef(null);
  const stageRef = useRef(null);
  const touchStart = useRef(null);

  const total = media.length;
  const current = media[index];
  const showingVideo = isVideo(current);
  // The photo sliding out stays on screen beside the new one until its animation ends.
  const photos = [leaving, index].filter((i) => i !== null && !isVideo(media[i]));

  const show = (next, forward) => setView((view) => (
    next === view.index ? view : { index: next, direction: forward ? "next" : "prev", leaving: view.index }
  ));
  const move = (step) => show((index + step + total) % total, step > 0);
  const startClosing = () => setClosing(true); // onClose runs when the fade-out ends

  useEffect(() => {
    const root = document.documentElement; // global.css makes <html> the scroller, not <body>
    const previousOverflow = root.style.overflow;
    openerRef.current ??= document.activeElement;
    if (!dialogRef.current.open) dialogRef.current.showModal();
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previousOverflow;
      openerRef.current?.focus?.();
    };
  }, []);

  useEffect(() => {
    activeThumbRef.current?.scrollIntoView?.({ block: "nearest", inline: "center" });
    const next = media[(index + 1) % media.length];
    if (media.length > 1 && !isVideo(next)) new Image().src = fullSize(next);
  }, [index, media]);

  const handleKeyDown = (e) => {
    if (total < 2 || e.target.tagName === "VIDEO") return; // arrows seek inside a video
    if (e.key === "ArrowLeft") move(-1);
    if (e.key === "ArrowRight") move(1);
  };

  const drag = (distance) => {
    stageRef.current.toggleAttribute("data-dragging", distance !== 0);
    stageRef.current.style.setProperty("--drag", `${distance}px`);
  };

  const handleTouchStart = (e) => {
    drag(0);
    const { clientX: x, clientY: y } = e.touches[0];
    touchStart.current = e.touches.length === 1 ? { x, y } : null; // two fingers = pinch zoom
  };

  // The photo follows the finger
  const handleTouchMove = (e) => {
    const start = touchStart.current;
    if (!start || total < 2 || e.target.tagName === "VIDEO") return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    drag(Math.abs(dx) > Math.abs(dy) ? dx : 0);
  };

  const handleTouchCancel = () => {
    touchStart.current = null;
    drag(0);
  };

  const handleTouchEnd = (e) => {
    drag(0);
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || total < 2 || e.target.tagName === "VIDEO") return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
  };

  return (
    <dialog
      ref={dialogRef}
      className="photo-viewer"
      aria-label="Property photos"
      data-closing={closing || undefined}
      onCancel={(e) => { e.preventDefault(); startClosing(); }}
      onClose={onClose}
      onAnimationEnd={(e) => { if (closing && e.target === e.currentTarget) onClose(); }}
      onKeyDown={handleKeyDown}
    >
      <div className="photo-viewer__bar">
        <span className="photo-viewer__count" aria-live="polite">{index + 1} / {total}</span>
        <button type="button" className="photo-viewer__button" onClick={startClosing} aria-label="Close gallery">
          <X size={22} aria-hidden="true" />
        </button>
      </div>

      <div
        ref={stageRef}
        className="photo-viewer__stage"
        data-direction={direction}
        onClick={(e) => { if (e.target === e.currentTarget) startClosing(); }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchCancel={handleTouchCancel}
        onTouchEnd={handleTouchEnd}
      >
        {showingVideo && (
          <video key={`video-${index}`} className="photo-viewer__media" data-loaded src={current} controls playsInline preload="metadata" />
        )}
        {!showingVideo && !loaded[index] && <span className="photo-viewer__spinner" role="status" aria-label="Loading photo" />}
        {photos.map((i) => (
          <img
            key={i}
            className="photo-viewer__media"
            src={fullSize(media[i])}
            alt={i === index ? `Property photo ${i + 1} of ${total}` : ""}
            draggable={false}
            data-loaded={loaded[i] || undefined}
            data-leaving={i !== index || undefined}
            onLoad={() => setLoaded((all) => ({ ...all, [i]: true }))}
            onError={handleImageError(media[i])}
            onAnimationEnd={() => { if (i !== index) setView((view) => ({ ...view, leaving: null })); }}
          />
        ))}

        {total > 1 && (
          <>
            <button type="button" className="photo-viewer__button photo-viewer__button--prev" onClick={() => move(-1)} aria-label="Previous photo">
              <ChevronLeft size={26} aria-hidden="true" />
            </button>
            <button type="button" className="photo-viewer__button photo-viewer__button--next" onClick={() => move(1)} aria-label="Next photo">
              <ChevronRight size={26} aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {total > 1 && (
        <div className="photo-viewer__thumbs">
          {media.map((url, i) => (
            <button
              key={`${url}-${i}`}
              ref={i === index ? activeThumbRef : null}
              type="button"
              className="photo-viewer__thumb"
              onClick={() => show(i, i > index)}
              aria-label={`Show ${isVideo(url) ? "video" : "photo"} ${i + 1}`}
              aria-current={i === index ? "true" : undefined}
            >
              {isVideo(url) ? (
                <Play size={20} aria-hidden="true" />
              ) : (
                <img
                  src={getOptimizedImageUrl(url, { width: 200, crop: "limit" })}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  onError={handleImageError(url)}
                />
              )}
            </button>
          ))}
        </div>
      )}
    </dialog>
  );
};

export default PropertyLightbox;
