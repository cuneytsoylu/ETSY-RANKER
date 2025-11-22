import { ExternalLink, Link2 } from 'lucide-react';
import { KeywordAnalysisResult } from '../types';

interface DataSourcesProps {
  data: KeywordAnalysisResult;
}

export default function DataSources({ data }: DataSourcesProps) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-etsy-slate-200 p-6">
      <div className="flex items-center space-x-2 mb-4">
        <Link2 className="h-5 w-5 text-etsy-slate-600" />
        <h2 className="text-xl font-bold text-etsy-slate-900">Data Sources</h2>
        <span className="ml-auto text-sm text-etsy-slate-500 bg-etsy-slate-100 px-2 py-1 rounded-full">
          {data.dataSources.length} URLs
        </span>
      </div>
      {data.dataSources.length > 0 ? (
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {data.dataSources.map((url, index) => (
            <a
              key={index}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center space-x-2 p-3 bg-etsy-slate-50 hover:bg-etsy-slate-100 rounded-lg transition-colors group"
            >
              <ExternalLink className="h-4 w-4 text-etsy-slate-400 group-hover:text-etsy-orange transition-colors" />
              <span className="text-sm text-etsy-slate-700 truncate flex-1">{url}</span>
            </a>
          ))}
        </div>
      ) : (
        <p className="text-sm text-etsy-slate-500 italic text-center py-4">
          No data sources available. This may indicate the search did not return Etsy-specific results.
        </p>
      )}
    </div>
  );
}

