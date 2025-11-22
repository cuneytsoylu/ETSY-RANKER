import { TrendingUp, Users, BarChart3, Activity } from 'lucide-react';
import MetricCard from './MetricCard';
import { KeywordAnalysisResult } from '../types';

interface MetricCardsProps {
  data: KeywordAnalysisResult;
}

export default function MetricCards({ data }: MetricCardsProps) {
  // Extract trend indicator from trendData
  const getTrendIndicator = () => {
    if (data.trendData.length < 2) return undefined;
    const recent = data.trendData.slice(-3);
    const avgRecent = recent.reduce((sum, d) => sum + d.value, 0) / recent.length;
    const older = data.trendData.slice(0, 3);
    const avgOlder = older.reduce((sum, d) => sum + d.value, 0) / older.length;
    
    if (avgRecent > avgOlder * 1.1) return '↑ Trending Up';
    if (avgRecent < avgOlder * 0.9) return '↓ Trending Down';
    return '→ Stable';
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      <MetricCard
        title="SEO Score"
        value={`${data.score}/100`}
        icon={BarChart3}
        color="orange"
      />
      <MetricCard
        title="Search Volume"
        value={data.searchVolumeLabel}
        icon={Activity}
        color="blue"
        trend={getTrendIndicator()}
      />
      <MetricCard
        title="Competition"
        value={data.competitionLabel}
        icon={Users}
        color="purple"
      />
      <MetricCard
        title="Trend"
        value={getTrendIndicator() || 'Stable'}
        icon={TrendingUp}
        color="green"
      />
    </div>
  );
}

