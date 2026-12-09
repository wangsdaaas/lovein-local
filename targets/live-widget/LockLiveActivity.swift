import ActivityKit
import SwiftUI
import WidgetKit

@available(iOS 16.2, *)
struct LockLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: LockLiveAttributes.self) { context in
      // Lock Screen / Banner presentation
      VStack(alignment: .leading, spacing: 8) {
        HStack {
          Image(systemName: iconName(for: context.state))
            .foregroundColor(Color(red: 0.84, green: 0.64, blue: 0.48))
          Text(context.state.title)
            .font(.headline)
            .foregroundColor(.white)
          Spacer()
          Text(context.state.label)
            .font(.caption.bold())
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(Color.white.opacity(0.14))
            .clipShape(Capsule())
            .foregroundColor(.white)
        }

        HStack(alignment: .firstTextBaseline) {
          if let endsAt = context.state.endsAt, !context.state.done {
            Text(timerInterval: context.state.startedAt...endsAt, countsDown: true)
              .font(.system(.title2, design: .monospaced).bold())
              .foregroundColor(Color(red: 0.96, green: 0.87, blue: 0.78))
          } else {
            Text(context.state.done ? "Unlocked / Done" : context.state.detail)
              .font(.system(.title3, design: .rounded).bold())
              .foregroundColor(Color(red: 0.65, green: 0.90, blue: 0.72))
          }
          Spacer()
          Text(context.state.detail)
            .font(.caption)
            .foregroundColor(.white.opacity(0.75))
            .lineLimit(1)
        }
      }
      .padding(16)
      .activityBackgroundTint(Color(red: 0.14, green: 0.09, blue: 0.07))
      .activitySystemActionForegroundColor(.white)
      .widgetURL(URL(string: "loveinlocal://lock"))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          HStack(spacing: 6) {
            Image(systemName: iconName(for: context.state))
              .foregroundColor(Color(red: 0.84, green: 0.64, blue: 0.48))
            Text(context.state.label)
              .font(.caption.bold())
              .foregroundColor(.white)
          }
        }
        DynamicIslandExpandedRegion(.trailing) {
          if let endsAt = context.state.endsAt, !context.state.done {
            Text(timerInterval: context.state.startedAt...endsAt, countsDown: true)
              .font(.system(.caption, design: .monospaced).bold())
              .foregroundColor(Color(red: 0.96, green: 0.87, blue: 0.78))
          } else {
            Text(context.state.done ? "Done" : "Active")
              .font(.caption.bold())
              .foregroundColor(.green)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 4) {
            Text(context.state.title)
              .font(.subheadline.bold())
              .foregroundColor(.white)
            Text(context.state.detail)
              .font(.caption2)
              .foregroundColor(.white.opacity(0.75))
              .lineLimit(1)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      } compactLeading: {
        Image(systemName: iconName(for: context.state))
          .foregroundColor(Color(red: 0.84, green: 0.64, blue: 0.48))
      } compactTrailing: {
        if let endsAt = context.state.endsAt, !context.state.done {
          Text(timerInterval: context.state.startedAt...endsAt, countsDown: true)
            .font(.system(.caption2, design: .monospaced).bold())
            .frame(maxWidth: 52)
        } else {
          Text(context.state.done ? "OK" : "LIVE")
            .font(.caption2.bold())
        }
      } minimal: {
        Image(systemName: iconName(for: context.state))
          .foregroundColor(Color(red: 0.84, green: 0.64, blue: 0.48))
      }
      .widgetURL(URL(string: "loveinlocal://lock"))
    }
  }

  private func iconName(for state: LockLiveAttributes.ContentState) -> String {
    if state.done { return "lock.open.fill" }
    switch state.kind {
    case "track": return "figure.run"
    case "ble": return "dot.radiowaves.left.and.right"
    default: return "lock.fill"
    }
  }
}
