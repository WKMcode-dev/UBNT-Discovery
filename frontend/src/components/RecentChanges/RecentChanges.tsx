import type { DeviceEvent } from '../../types/inventory'
import { eventLabel, eventTone } from '../../utils/inventory'

export function RecentChanges({ events }: { events: DeviceEvent[] }) {
  if (events.length === 0) return null
  return (
    <section className="recent-changes surface-panel" data-gsap="reveal">
      <div className="section-heading">
        <div><span>Alterações detectadas nesta busca</span><strong>{events.length}</strong></div>
      </div>
      <div className="recent-change-grid">
        {events.slice(0, 8).map((event) => (
          <article key={event.id} className={`change-chip tone-${eventTone(event)}`}>
            <strong>{eventLabel(event)}</strong>
            <span className="mono">{event.deviceId}</span>
            {event.previousValue && event.newValue && <small>{event.previousValue} → {event.newValue}</small>}
            {!event.previousValue && event.newValue && <small>{event.newValue}</small>}
          </article>
        ))}
      </div>
    </section>
  )
}
