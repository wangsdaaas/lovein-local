import ActivityKit
import Foundation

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
}
