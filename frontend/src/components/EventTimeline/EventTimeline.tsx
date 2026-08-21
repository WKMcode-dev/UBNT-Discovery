import type { DeviceEvent, StoredDevice } from '../../types/inventory'
import { eventLabel, eventTone, formatDateTime } from '../../utils/inventory'

interface EventTimelineProps {
  events: DeviceEvent[]
  devices?: StoredDevice[]
  compact?: boolean
}

export function EventTimeline({ events, devices = [], compact = false }: EventTimelineProps) {
  const names = new Map(devices.map((device) => [device.id, device.alias || device.product || device.hostname || device.mac]))
  if (events.length === 0) return <div className="timeline-empty">Nenhuma alteração registrada ainda.</div>

  return (
    <div className={`event-timeline ${compact ? 'compact' : ''}`}>
      {events.map((event) => (
        <article key={event.id} className={`event-item tone-${eventTone(event)}`}>
          <span className="event-marker" aria-hidden="true" />
          <div className="event-content">
            <div className="event-topline">
              <strong>{eventLabel(event)}</strong>
              <time>{formatDateTime(event.timestampMs)}</time>
            </div>
            <span className="event-device">{names.get(event.deviceId) || event.deviceId}</span>
            {(event.previousValue || event.newValue) && (
              <div className="event-change">
                {event.previousValue && <code>{event.previousValue}</code>}
                {event.previousValue && event.newValue && <span>→</span>}
                {event.newValue && <code>{event.newValue}</code>}
              </div>
            )}
          </div>
        </article>
      ))}
    </div>
  )
}
