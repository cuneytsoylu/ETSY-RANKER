import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string;
  icon: LucideIcon;
  color: 'orange' | 'blue' | 'green' | 'purple';
  trend?: string;
}

export default function MetricCard({ title, value, icon: Icon, color, trend }: MetricCardProps) {
  const colorClasses = {
    orange: 'bg-etsy-orange/10 text-etsy-orange border-etsy-orange/20',
    blue: 'bg-blue-50 text-blue-600 border-blue-200',
    green: 'bg-green-50 text-green-600 border-green-200',
    purple: 'bg-purple-50 text-purple-600 border-purple-200',
  };

  return (
    <div className={`bg-white rounded-xl shadow-sm border ${colorClasses[color]} p-6`}>
      <div className="flex items-center justify-between mb-2">
        <div className={`p-2 rounded-lg ${colorClasses[color]}`}>
          <Icon className="h-5 w-5" />
        </div>
        {trend && (
          <span className="text-xs font-medium text-etsy-slate-500">{trend}</span>
        )}
      </div>
      <h3 className="text-sm font-medium text-etsy-slate-600 mb-1">{title}</h3>
      <p className="text-2xl font-bold text-etsy-slate-900">{value}</p>
    </div>
  );
}

