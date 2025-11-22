import { Sparkles, Trophy } from 'lucide-react';
import { KeywordAnalysisResult } from '../types';

interface TitleAnalysisProps {
  data: KeywordAnalysisResult;
}

export default function TitleAnalysis({ data }: TitleAnalysisProps) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-etsy-slate-200 p-6 mb-8">
      <h2 className="text-xl font-bold text-etsy-slate-900 mb-6">Title Analysis</h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* AI Recommended Titles */}
        <div>
          <div className="flex items-center space-x-2 mb-4">
            <Sparkles className="h-5 w-5 text-etsy-orange" />
            <h3 className="text-lg font-semibold text-etsy-slate-900">AI Recommended Titles</h3>
          </div>
          <div className="space-y-3">
            {data.generatedTitles.length > 0 ? (
              data.generatedTitles.map((title, index) => (
                <div
                  key={index}
                  className="p-4 bg-etsy-orange/5 border border-etsy-orange/20 rounded-lg hover:bg-etsy-orange/10 transition-colors"
                >
                  <p className="text-sm text-etsy-slate-700">{title}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-etsy-slate-500 italic">No titles generated</p>
            )}
          </div>
        </div>

        {/* Top Competitor Titles */}
        <div>
          <div className="flex items-center space-x-2 mb-4">
            <Trophy className="h-5 w-5 text-etsy-slate-600" />
            <h3 className="text-lg font-semibold text-etsy-slate-900">Top Competitor Titles</h3>
          </div>
          <div className="space-y-3">
            {data.marketLeaders.length > 0 ? (
              data.marketLeaders.map((leader, index) => (
                <div
                  key={index}
                  className="p-4 bg-etsy-slate-50 border border-etsy-slate-200 rounded-lg hover:bg-etsy-slate-100 transition-colors"
                >
                  <p className="text-sm text-etsy-slate-700 mb-1">{leader.title}</p>
                  <p className="text-xs font-medium text-etsy-orange">{leader.price}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-etsy-slate-500 italic">No competitor data available</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

