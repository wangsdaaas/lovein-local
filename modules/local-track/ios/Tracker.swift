import Foundation
import CoreLocation
import CoreMotion

final class Tracker: NSObject, CLLocationManagerDelegate {
  struct TrackPoint {
    let latitude: Double
    let longitude: Double
    let accuracy: Double
    let timestampMs: Double
  }

  private let locationManager = CLLocationManager()
  private let pedometer = CMPedometer()
  private(set) var isRecording = false
  private(set) var startedAt: Date?
  private(set) var points: [TrackPoint] = []
  private(set) var steps: Int = 0
  private(set) var totalDistanceMeters: Double = 0
  var onUpdate: (([String: Any]) -> Void)?

  override init() {
    super.init()
    locationManager.delegate = self
    locationManager.desiredAccuracy = kCLLocationAccuracyBest
    locationManager.activityType = .fitness
    locationManager.distanceFilter = 5
    locationManager.pausesLocationUpdatesAutomatically = false
  }

  func start() throws {
    guard !isRecording else {
      throw NSError(domain: "E_TRACK_ACTIVE", code: 1, userInfo: [
        NSLocalizedDescriptionKey: "Another recording is still on this phone"
      ])
    }
    let auth = locationManager.authorizationStatus
    guard auth == .authorizedAlways || auth == .authorizedWhenInUse else {
      throw NSError(domain: "E_TRACK_PERM", code: 2, userInfo: [
        NSLocalizedDescriptionKey: "Location access is not granted"
      ])
    }

    if let modes = Bundle.main.object(forInfoDictionaryKey: "UIBackgroundModes") as? [String],
       modes.contains("location") {
      locationManager.allowsBackgroundLocationUpdates = true
    }

    points = []
    steps = 0
    totalDistanceMeters = 0
    startedAt = Date()
    isRecording = true
    locationManager.startUpdatingLocation()

    if CMPedometer.isStepCountingAvailable(), let start = startedAt {
      pedometer.startUpdates(from: start) { [weak self] data, _ in
        guard let self = self, let data = data else { return }
        self.steps = data.numberOfSteps.intValue
        self.emitSnapshot()
      }
    }
  }

  func stop() -> [String: Any] {
    locationManager.stopUpdatingLocation()
    pedometer.stopUpdates()
    isRecording = false
    let endedAt = Date()
    let result = buildSnapshot(endedAt: endedAt)
    return result
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard isRecording else { return }
    for loc in locations where loc.horizontalAccuracy >= 0 && loc.horizontalAccuracy <= 45 {
      if let last = points.last {
        let prev = CLLocation(latitude: last.latitude, longitude: last.longitude)
        let delta = loc.distance(from: prev)
        if delta < 2.0 { continue }
        totalDistanceMeters += delta
      }
      points.append(TrackPoint(
        latitude: loc.coordinate.latitude,
        longitude: loc.coordinate.longitude,
        accuracy: loc.horizontalAccuracy,
        timestampMs: loc.timestamp.timeIntervalSince1970 * 1000.0
      ))
    }
    emitSnapshot()
  }

  private func emitSnapshot() {
    onUpdate?(buildSnapshot(endedAt: nil))
  }

  func buildSnapshot(endedAt: Date?) -> [String: Any] {
    let startMs = (startedAt ?? Date()).timeIntervalSince1970 * 1000.0
    let endMs = (endedAt ?? Date()).timeIntervalSince1970 * 1000.0
    return [
      "isRecording": isRecording,
      "startedAt": startMs,
      "endedAt": endMs,
      "distanceMeters": totalDistanceMeters,
      "steps": steps,
      "points": points.map { [
        "latitude": $0.latitude,
        "longitude": $0.longitude,
        "accuracy": $0.accuracy,
        "timestamp": $0.timestampMs
      ] }
    ]
  }
}
