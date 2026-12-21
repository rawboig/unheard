import { NativeModule, requireNativeModule } from 'expo';

type Events = {
  onLikeCommand: (event: { isLiked: boolean }) => void;
  onNextCommand: () => void;
  onPreviousCommand: () => void;
  onPlayCommand: () => void;
  onPauseCommand: () => void;
};

declare class UnheardNowPlayingModule extends NativeModule<Events> {
  setLiked(isLiked: boolean): void;
  setQueueControls(hasPrevious: boolean, hasNext: boolean): void;
}

export default requireNativeModule<UnheardNowPlayingModule>('UnheardNowPlaying');
