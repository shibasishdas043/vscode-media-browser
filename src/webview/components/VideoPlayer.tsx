import React, { useRef, useState, useEffect } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  Maximize
} from 'lucide-react';
import { MediaItem } from '../../types';

interface VideoPlayerProps {
  item: MediaItem;
  onDimensionsLoaded: (w: number, h: number) => void;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({ item, onDimensionsLoaded }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isLooping, setIsLooping] = useState(true);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  }, [item.id]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play().then(() => setIsPlaying(true));
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setCurrentTime(val);
    if (videoRef.current) {
      videoRef.current.currentTime = val;
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
      setIsMuted(val === 0);
    }
  };

  const handleRateChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
  };

  const formatTime = (seconds: number) => {
    if (isNaN(seconds)) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        padding: 20,
      }}
    >
      <video
        ref={videoRef}
        src={item.webviewUri}
        loop={isLooping}
        style={{
          maxWidth: '85vw',
          maxHeight: '70vh',
          borderRadius: 8,
          boxShadow: '0 10px 40px rgba(0,0,0,0.6)',
          cursor: 'pointer',
        }}
        onClick={togglePlay}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setDuration(v.duration || 0);
          if (v.videoWidth && v.videoHeight) {
            onDimensionsLoaded(v.videoWidth, v.videoHeight);
          }
        }}
      />

      {/* Floating Video Control Bar */}
      <div
        style={{
          width: '90%',
          maxWidth: 680,
          background: 'rgba(15, 15, 24, 0.88)',
          backdropFilter: 'blur(12px)',
          borderRadius: 'var(--mb-radius-lg)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          padding: '10px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          marginTop: 16,
          boxShadow: '0 8px 30px rgba(0,0,0,0.5)',
        }}
      >
        {/* Scrubber */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 11, fontFamily: 'monospace', opacity: 0.7 }}>
            {formatTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onChange={handleSeek}
            style={{ flex: 1, cursor: 'pointer' }}
          />
          <span style={{ fontSize: 11, fontFamily: 'monospace', opacity: 0.7 }}>
            {formatTime(duration)}
          </span>
        </div>

        {/* Buttons Row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="btn-icon"
              onClick={togglePlay}
              title={isPlaying ? 'Pause' : 'Play'}
              style={{ width: 34, height: 34, background: 'var(--mb-accent)', color: '#000' }}
            >
              {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            </button>

            {/* Volume */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 6 }}>
              <button className="btn-icon" onClick={toggleMute} title={isMuted ? 'Unmute' : 'Mute'}>
                {isMuted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                style={{ width: 65, cursor: 'pointer' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {/* Speed selector */}
            <select
              className="sort-select"
              value={playbackRate}
              onChange={(e) => handleRateChange(Number(e.target.value))}
              style={{ padding: '4px 8px', fontSize: 11 }}
            >
              <option value={0.5}>0.5×</option>
              <option value={0.75}>0.75×</option>
              <option value={1}>1.0×</option>
              <option value={1.25}>1.25×</option>
              <option value={1.5}>1.5×</option>
              <option value={2}>2.0×</option>
            </select>

            {/* Loop Toggle */}
            <button
              className={`btn-icon ${isLooping ? 'active' : ''}`}
              onClick={() => setIsLooping(!isLooping)}
              title={isLooping ? 'Loop: ON' : 'Loop: OFF'}
            >
              <RotateCcw size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

