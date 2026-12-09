import { CheckCircle2, Clock, XCircle } from 'lucide-react';

const STATUS_STYLES = {
  PENDING: {
    label: 'Pending Review',
    classes: 'border-amber-200 bg-amber-50 text-amber-800',
    Icon: Clock,
  },
  APPROVED: {
    label: 'Approved',
    classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    Icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'border-rose-200 bg-rose-50 text-rose-800',
    Icon: XCircle,
  },
};

export default function ApprovalStatusBadge({ status }) {
  const config = STATUS_STYLES[status] || STATUS_STYLES.PENDING;
  const Icon = config.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${config.classes}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {config.label}
    </span>
  );
}
