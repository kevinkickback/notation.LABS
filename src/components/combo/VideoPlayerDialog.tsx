import { ArrowsOutIcon } from '@phosphor-icons/react';
import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react';
import { useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useSettingsActions } from '@/context/SettingsContext';
import { useIsMobile } from '@/hooks/useIsMobile';
import { getYouTubeEmbedUrl } from '@/lib/media/youtube';

const VIDEO_PLAYER_WIDTHS = {
  sm: 526,
  md: 854,
  lg: 1280,
  xl: 1920,
} as const;
type VideoSize = keyof typeof VIDEO_PLAYER_WIDTHS;

interface VideoPlayerDialogProps {
  open: boolean;
  onClose: () => void;
  videoUrl: string | null;
  title: string;
  videoSize: VideoSize;
  onVideoSizeChange: (size: VideoSize) => void;
}

type WebkitFullscreenVideoElement = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
};

export function VideoPlayerDialog({
  open,
  onClose,
  videoUrl,
  title,
  videoSize,
  onVideoSizeChange,
}: VideoPlayerDialogProps) {
  const { setSetting } = useSettingsActions();
  const isMobile = useIsMobile();
  const youtubeEmbedUrl = videoUrl ? getYouTubeEmbedUrl(videoUrl) : null;
  const mediaContainerRef = useRef<HTMLDivElement>(null);

  const handleSizeChange = async (size: VideoSize) => {
    onVideoSizeChange(size);
    await setSetting('videoPlayerSize', size);
  };

  const handleFullscreen = () => {
    const el = mediaContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      el.requestFullscreen().catch(() => {});
    }
  };

  const handleVideoDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLVideoElement>) => {
      const element = event.currentTarget as WebkitFullscreenVideoElement;
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        element.requestFullscreen().catch(() => {
          element.webkitEnterFullscreen?.();
        });
      }
    },
    [],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className="demo-video-dialog flex flex-col motion-safe:transition-[max-width] duration-200"
        style={
          {
            '--demo-player-width': `${VIDEO_PLAYER_WIDTHS[videoSize]}px`,
          } as CSSProperties
        }
      >
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <DialogTitle
              accented
              className="min-w-0 flex-1 basis-52 wrap-anywhere"
            >
              {title} — Demo
            </DialogTitle>
            <fieldset
              aria-label="Video display"
              className="flex shrink-0 items-center gap-1"
            >
              {isMobile ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2"
                  onClick={handleFullscreen}
                  title="Fullscreen"
                  aria-label="Fullscreen"
                >
                  <ArrowsOutIcon className="size-4" />
                </Button>
              ) : (
                (['sm', 'md', 'lg', 'xl'] as const).map((size) => (
                  <Button
                    key={size}
                    variant={videoSize === size ? 'secondary' : 'ghost'}
                    size="sm"
                    className="h-7 px-2 text-xs font-mono"
                    onClick={() => handleSizeChange(size)}
                    aria-pressed={videoSize === size}
                  >
                    {size.toUpperCase()}
                  </Button>
                ))
              )}
            </fieldset>
          </div>
        </DialogHeader>
        {videoUrl &&
          (youtubeEmbedUrl ? (
            <div
              ref={mediaContainerRef}
              className="relative aspect-video min-h-[200px] w-full"
            >
              <iframe
                src={youtubeEmbedUrl}
                className="absolute inset-y-0 left-1/2 h-full max-w-full -translate-x-1/2 aspect-video rounded-lg"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                title={`${title} — Demo`}
              />
            </div>
          ) : (
            <div ref={mediaContainerRef}>
              <video
                src={videoUrl}
                controls
                autoPlay
                onDoubleClick={handleVideoDoubleClick}
                className="max-h-[var(--demo-available-height)] w-full rounded-lg object-contain"
              >
                <track
                  kind="captions"
                  src="data:text/vtt;charset=utf-8,WEBVTT%0A%0A"
                  srcLang="en"
                  label="English"
                  default
                />
              </video>
            </div>
          ))}
      </DialogContent>
    </Dialog>
  );
}
