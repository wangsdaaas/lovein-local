import SwiftUI
import WidgetKit

@main
struct LockLiveBundle: WidgetBundle {
  var body: some Widget {
    if #available(iOS 16.2, *) {
      LockLiveActivity()
    }
  }
}
