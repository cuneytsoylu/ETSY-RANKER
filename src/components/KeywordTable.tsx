import { KeywordAnalysisResult } from '../types';

interface KeywordTableProps {
  data: KeywordAnalysisResult;
}

export default function KeywordTable({ data }: KeywordTableProps) {
  const getCompetitionBadgeColor = (competition: string) => {
    switch (competition) {
      case 'Low':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'Medium':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'High':
        return 'bg-red-100 text-red-700 border-red-200';
      default:
        return 'bg-etsy-slate-100 text-etsy-slate-700 border-etsy-slate-200';
    }
  };

  const formatNumber = (num: number) => {
    if (num >= 1000) {
      return `${(num / 1000).toFixed(1)}K`;
    }
    return num.toString();
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-etsy-slate-200 p-6 mb-8">
      <h2 className="text-xl font-bold text-etsy-slate-900 mb-6">Related Keywords</h2>
      {data.relatedKeywords.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-etsy-slate-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-etsy-slate-700">Keyword</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-etsy-slate-700">Search Volume</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-etsy-slate-700">CPC</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-etsy-slate-700">CTR</th>
                <th className="text-center py-3 px-4 text-sm font-semibold text-etsy-slate-700">Competition</th>
              </tr>
            </thead>
            <tbody>
              {data.relatedKeywords.map((keyword, index) => (
                <tr
                  key={index}
                  className="border-b border-etsy-slate-100 hover:bg-etsy-slate-50 transition-colors"
                >
                  <td className="py-3 px-4">
                    <span className="text-sm font-medium text-etsy-slate-900">{keyword.keyword}</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="text-sm text-etsy-slate-700">{formatNumber(keyword.searchVolume)}/mo</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="text-sm text-etsy-slate-700">${keyword.cpc.toFixed(2)}</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="text-sm text-etsy-slate-700">{keyword.ctr.toFixed(1)}%</span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getCompetitionBadgeColor(
                        keyword.competition
                      )}`}
                    >
                      {keyword.competition}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-etsy-slate-500 italic text-center py-8">No related keywords data available</p>
      )}
    </div>
  );
}

