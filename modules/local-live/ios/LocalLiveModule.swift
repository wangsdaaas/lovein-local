import ExpoModulesCore
#if canImport(ActivityKit)
import ActivityKit
#endif

#if canImport(ActivityKit)
@available(iOS 16.2, *)
public struct LockLiveAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var kind: String
    public var title: String
    public var label: String
    public var detail: String
    public var startedAt: Date
    public var endsAt: Date?
    public var done: Bool

    public init(
      kind: String,
      title: String,
      label: String,
      detail: String,
      startedAt: Date,
      endsAt: Date?,
      done: Bool
    ) {
      self.kind = kind
      self.title = title
      self.label = label
      self.detail = detail
      self.startedAt = startedAt
      self.endsAt = endsAt
      self.done = done
    }
  }

  public var sessionId: String

  public init(sessionId: String) {
    self.sessionId = sessionId
  }
}
#endif

public final class LocalLiveModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LocalLive")

    Function("areActivitiesEnabled") { () -> Bool in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        return ActivityAuthorizationInfo().areActivitiesEnabled
      }
      #endif
      return false
    }

    AsyncFunction("startActivity") { (payload: [String: Any], promise: Promise) in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
          promise.resolve(nil)
          return
        }
        do {
          let sessionId = (payload["sessionId"] as? String) ?? UUID().uuidString
          let state = Self.makeState(from: payload)
          let attrs = LockLiveAttributes(sessionId: sessionId)
          let content = ActivityContent(state: state, staleDate: state.endsAt)
          let activity = try Activity<LockLiveAttributes>.request(
            attributes: attrs,
            content: content,
            pushType: nil
          )
          promise.resolve(activity.id)
        } catch {
          promise.reject("E_LIVE_START", error.localizedDescription)
        }
        return
      }
      #endif
      promise.resolve(nil)
    }

    AsyncFunction("updateActivity") { (activityId: String?, payload: [String: Any], promise: Promise) in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        let state = Self.makeState(from: payload)
        let content = ActivityContent(state: state, staleDate: state.endsAt)
        Task {
          for activity in Activity<LockLiveAttributes>.activities {
            if activityId == nil || activity.id == activityId {
              await activity.update(content)
            }
          }
          promise.resolve(true)
        }
        return
      }
      #endif
      promise.resolve(false)
    }

    AsyncFunction("endActivity") { (activityId: String?, payload: [String: Any]?, promise: Promise) in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        let finalState = payload.map { Self.makeState(from: $0) }
        Task {
          for activity in Activity<LockLiveAttributes>.activities {
            if activityId == nil || activity.id == activityId {
              if let finalState = finalState {
                await activity.end(ActivityContent(state: finalState, staleDate: nil), dismissalPolicy: .immediate)
              } else {
                await activity.end(nil, dismissalPolicy: .immediate)
              }
            }
          }
          promise.resolve(true)
        }
        return
      }
      #endif
      promise.resolve(false)
    }
  }

  #if canImport(ActivityKit)
  @available(iOS 16.2, *)
  private static func makeState(from payload: [String: Any]) -> LockLiveAttributes.ContentState {
    let kind = (payload["kind"] as? String) ?? "lock"
    let title = (payload["title"] as? String) ?? "LoveIn Local"
    let label = (payload["label"] as? String) ?? ""
    let detail = (payload["detail"] as? String) ?? ""
    let startedMs = (payload["startedAt"] as? Double) ?? (Date().timeIntervalSince1970 * 1000.0)
    let endsMs = payload["endsAt"] as? Double
    let done = (payload["done"] as? Bool) ?? false
    return LockLiveAttributes.ContentState(
      kind: kind,
      title: title,
      label: label,
      detail: detail,
      startedAt: Date(timeIntervalSince1970: startedMs / 1000.0),
      endsAt: endsMs.map { Date(timeIntervalSince1970: $0 / 1000.0) },
      done: done
    )
  }
  #endif
}
