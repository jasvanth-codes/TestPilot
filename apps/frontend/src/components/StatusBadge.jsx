export default function StatusBadge({ status }) {
  const normalized = (status || 'INFO').toLowerCase();
  const label = status === 'NEVER_RUN' ? 'Not Tested' : status;
  return <span className={`badge badge-${normalized}`}>{label}</span>;
}
