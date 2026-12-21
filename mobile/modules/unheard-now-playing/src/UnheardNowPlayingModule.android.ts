const UnheardNowPlaying = {
  setLiked(_isLiked: boolean) {},
  setQueueControls(_hasPrevious: boolean, _hasNext: boolean) {},
  addListener(_event: string, _listener: (event: any) => void) {
    return { remove() {} };
  },
};
export default UnheardNowPlaying;
