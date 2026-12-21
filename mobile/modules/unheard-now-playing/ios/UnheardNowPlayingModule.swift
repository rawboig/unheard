import ExpoModulesCore
import MediaPlayer

public class UnheardNowPlayingModule: Module {
  private var likeCommand: MPFeedbackCommand?
  private var likeTarget: Any?
  private var nextTarget: Any?
  private var previousTarget: Any?
  private var playTarget: Any?
  private var pauseTarget: Any?

  public func definition() -> ModuleDefinition {
    Name("UnheardNowPlaying")
    Events("onLikeCommand", "onNextCommand", "onPreviousCommand", "onPlayCommand", "onPauseCommand")

    OnCreate {
      let center = MPRemoteCommandCenter.shared()
      let like = center.likeCommand
      like.localizedTitle = "Like"
      like.isEnabled = true
      self.likeCommand = like
      self.likeTarget = like.addTarget { [weak self] _ in
        guard let self = self else { return .commandFailed }
        var info = MPNowPlayingInfoCenter.default().nowPlayingInfo ?? [:]
        let currentlyLiked = (info[MPMediaItemPropertyIsLiked] as? Bool) ?? false
        let nextLiked = !currentlyLiked
        info[MPMediaItemPropertyIsLiked] = nextLiked
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
        like.isActive = nextLiked
        self.sendEvent("onLikeCommand", ["isLiked": nextLiked])
        return .success
      }
      self.nextTarget = center.nextTrackCommand.addTarget { [weak self] _ in
        self?.sendEvent("onNextCommand", [:])
        return .success
      }
      self.previousTarget = center.previousTrackCommand.addTarget { [weak self] _ in
        self?.sendEvent("onPreviousCommand", [:])
        return .success
      }
      self.playTarget = center.playCommand.addTarget { [weak self] _ in
        self?.sendEvent("onPlayCommand", [:])
        return .success
      }
      self.pauseTarget = center.pauseCommand.addTarget { [weak self] _ in
        self?.sendEvent("onPauseCommand", [:])
        return .success
      }
      center.nextTrackCommand.isEnabled = false
      center.previousTrackCommand.isEnabled = false
    }

    OnDestroy {
      let center = MPRemoteCommandCenter.shared()
      if let target = self.likeTarget { self.likeCommand?.removeTarget(target) }
      if let target = self.nextTarget { center.nextTrackCommand.removeTarget(target) }
      if let target = self.previousTarget { center.previousTrackCommand.removeTarget(target) }
      if let target = self.playTarget { center.playCommand.removeTarget(target) }
      if let target = self.pauseTarget { center.pauseCommand.removeTarget(target) }
      self.likeCommand?.isEnabled = false
      center.nextTrackCommand.isEnabled = false
      center.previousTrackCommand.isEnabled = false
    }

    Function("setLiked") { (isLiked: Bool) in
      self.likeCommand?.isActive = isLiked
      var info = MPNowPlayingInfoCenter.default().nowPlayingInfo ?? [:]
      info[MPMediaItemPropertyIsLiked] = isLiked
      MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }

    Function("setQueueControls") { (hasPrevious: Bool, hasNext: Bool) in
      let center = MPRemoteCommandCenter.shared()
      center.previousTrackCommand.isEnabled = hasPrevious
      center.nextTrackCommand.isEnabled = hasNext
    }
  }
}
