import { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import Header from './components/Header';
import SearchInput from './components/SearchInput';
import MetricCards from './components/MetricCards';
import TitleAnalysis from './components/TitleAnalysis';
import TrendChart from './components/TrendChart';
import KeywordTable from './components/KeywordTable';
import DataSources from './components/DataSources';
import { GeminiService } from './services/geminiService';
import { KeywordAnalysisResult } from './types';

function App() {
  const [analysisResult, setAnalysisResult] = useState<KeywordAnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentKeyword, setCurrentKeyword] = useState<string>('');

  const handleSearch = async (keyword: string) => {
    setError(null);
    setIsLoading(true);
    setCurrentKeyword(keyword);
    setAnalysisResult(null);

    try {
      // Get API key from environment variable or prompt user
      const apiKey = import.meta.env.VITE_GOOGLE_GENAI_API_KEY;
      
      if (!apiKey) {
        throw new Error(
          'Google Gemini API key is required. Please set VITE_GOOGLE_GENAI_API_KEY in your .env file.'
        );
      }

      const geminiService = new GeminiService(apiKey);
      const result = await geminiService.analyzeKeyword(keyword);
      setAnalysisResult(result);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred';
      setError(errorMessage);
      console.error('Search error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-etsy-slate-50">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <SearchInput onSearch={handleSearch} isLoading={isLoading} />

        {error && (
          <div className="max-w-4xl mx-auto mb-8">
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start space-x-3">
              <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-red-900 mb-1">Error</h3>
                <p className="text-sm text-red-700">{error}</p>
              </div>
              <button
                onClick={() => setError(null)}
                className="text-red-400 hover:text-red-600 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {analysisResult && (
          <>
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-etsy-slate-900 mb-2">
                Analysis Results for: <span className="text-etsy-orange">"{currentKeyword}"</span>
              </h2>
            </div>

            <MetricCards data={analysisResult} />
            <TitleAnalysis data={analysisResult} />
            <TrendChart data={analysisResult} />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2">
                <KeywordTable data={analysisResult} />
              </div>
              <div>
                <DataSources data={analysisResult} />
              </div>
            </div>
          </>
        )}

        {!analysisResult && !isLoading && !error && (
          <div className="max-w-2xl mx-auto text-center py-16">
            <div className="bg-white rounded-xl shadow-sm border border-etsy-slate-200 p-12">
              <h2 className="text-2xl font-bold text-etsy-slate-900 mb-4">
                Start Your Keyword Research
              </h2>
              <p className="text-etsy-slate-600 mb-6">
                Enter a keyword above to get AI-powered SEO insights based on real Etsy search data.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
                <div className="p-4 bg-etsy-orange/5 rounded-lg">
                  <h3 className="font-semibold text-etsy-slate-900 mb-2">Evidence-Based</h3>
                  <p className="text-sm text-etsy-slate-600">
                    All metrics derived from actual Etsy search results
                  </p>
                </div>
                <div className="p-4 bg-etsy-orange/5 rounded-lg">
                  <h3 className="font-semibold text-etsy-slate-900 mb-2">AI-Powered</h3>
                  <p className="text-sm text-etsy-slate-600">
                    Leverages Google Gemini for intelligent analysis
                  </p>
                </div>
                <div className="p-4 bg-etsy-orange/5 rounded-lg">
                  <h3 className="font-semibold text-etsy-slate-900 mb-2">Comprehensive</h3>
                  <p className="text-sm text-etsy-slate-600">
                    Get scores, trends, competitors, and more
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;

