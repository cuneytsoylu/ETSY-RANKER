export interface KeywordAnalysisResult {
  score: number;
  searchVolumeLabel: string;
  competitionLabel: string;
  trendData: Array<{ month: string; value: number }>;
  relatedKeywords: Array<{
    keyword: string;
    searchVolume: number;
    cpc: number;
    ctr: number;
    competition: 'Low' | 'Medium' | 'High';
  }>;
  marketLeaders: Array<{
    title: string;
    price: string;
  }>;
  generatedTitles: string[];
  dataSources: string[];
}

