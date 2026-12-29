import { useEffect, useRef, useState } from 'react';

// Keep the reader's choice across replays in this tab, without creating a draft for a guest.
let enabled = true;

export function Soundtrack() {
  const audio = useRef<HTMLAudioElement>(null);
  const [status, setStatus] = useState<'on' | 'off' | 'blocked' | 'error'>(enabled ? 'on' : 'off');

  function start(player: HTMLAudioElement) {
    if (!enabled || document.hidden) return;
    player.volume = 0.42;
    void player.play().catch(error => {
      if (error.name !== 'AbortError' && enabled) setStatus(error.name === 'NotAllowedError' ? 'blocked' : 'error');
    });
  }

  useEffect(() => {
    const player = audio.current!;
    const onVisibility = () => {
      if (document.hidden) player.pause();
      else start(player);
    };
    start(player);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      player.pause();
    };
  }, []);

  const playing = status === 'on';
  return <div className="soundtrack">
    <audio ref={audio} src="/music/window-seat.mp3" loop preload="none"
      onPlaying={() => setStatus('on')} onPause={() => setStatus('off')}
      onError={() => setStatus('error')} />
    <button aria-label={playing ? '暂停背景音乐' : '播放背景音乐'} aria-pressed={playing}
      title="靠窗的座位 · 原创配乐" onClick={() => {
        const player = audio.current!;
        enabled = !playing;
        if (!enabled) {
          player.pause();
          setStatus('off');
        } else {
          if (status === 'error') player.load();
          start(player);
        }
      }}>
      <span className="equalizer" aria-hidden="true"><i/><i/><i/><i/></span>
      {status === 'error' ? '重试音乐' : playing ? '音乐' : '开启音乐'}
    </button>
  </div>;
}
