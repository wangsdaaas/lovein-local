import ExpoModulesCore

public final class LocalTrackModule: Module {
  private let tracker = Tracker()

  public func definition() -> ModuleDefinition {
    Name("LocalTrack")
    Events("onTrackUpdate")

    OnCreate {
      self.tracker.onUpdate = { [weak self] snapshot in
        self?.sendEvent("onTrackUpdate", snapshot)
      }
    }

    AsyncFunction("startRecording") { () -> Bool in
      try self.tracker.start()
      return true
    }

    AsyncFunction("stopRecording") { () -> [String: Any] in
      return self.tracker.stop()
    }

    Function("getStatus") { () -> [String: Any] in
      return self.tracker.buildSnapshot(endedAt: nil)
    }
  }
}
