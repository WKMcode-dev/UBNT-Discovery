interface StatusBadgeProps {
  label?: string
}

export function StatusBadge({ label = 'Detectado' }: StatusBadgeProps) {
  return (
    <span className="status-badge">
      <span className="status-dot" />
      {label}
    </span>
  )
}
