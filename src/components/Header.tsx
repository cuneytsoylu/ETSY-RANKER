import { Search } from 'lucide-react';

export default function Header() {
  return (
    <header className="bg-white shadow-sm border-b border-etsy-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-etsy-orange p-2 rounded-lg">
              <Search className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-etsy-slate-900">EtsyRanker AI</h1>
              <p className="text-sm text-etsy-slate-500">Keyword Research & SEO Tool</p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

