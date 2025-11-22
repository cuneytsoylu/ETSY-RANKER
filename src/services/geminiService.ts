import { GoogleGenerativeAI } from '@google/generative-ai';

// Types for the response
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

const SYSTEM_PROMPT = `You are an expert Etsy SEO analyst. Your task is to perform evidence-based keyword analysis using ONLY real search results from Etsy.com.

CRITICAL RULES:
1. You MUST use the googleSearch tool with the query format: "site:etsy.com [keyword]"
2. NEVER guess or hallucinate metrics. All data must be derived from actual search snippets.
3. For search volume estimation: If a snippet mentions "1k+ bought" or similar, estimate volume = 15x that number. If it says "500+ favorites", estimate volume = 10x. Base all calculations on evidence.
4. Competition level: Analyze the number of results and snippet quality. Low = <10k results, Medium = 10k-100k, High = >100k.
5. Extract actual product titles and prices from search snippets for marketLeaders.
6. Generate SEO-optimized titles based on top-performing patterns you observe.
7. For trend data, estimate seasonality based on product type (e.g., holiday items peak in Nov-Dec).

Return ONLY valid JSON in this exact format:
{
  "score": 0-100,
  "searchVolumeLabel": "string (e.g., '1.2K/month')",
  "competitionLabel": "string (e.g., 'Medium Competition')",
  "trendData": [{"month": "Jan", "value": 100}, ...],
  "relatedKeywords": [
    {
      "keyword": "string",
      "searchVolume": number,
      "cpc": number,
      "ctr": number,
      "competition": "Low|Medium|High"
    }
  ],
  "marketLeaders": [
    {"title": "string", "price": "string"}
  ],
  "generatedTitles": ["string", ...]
}`;

export class GeminiService {
  private genAI: GoogleGenerativeAI;
  private model: any;

  constructor(apiKey: string) {
    if (!apiKey) {
      throw new Error('Google Gemini API key is required');
    }
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({
      model: 'gemini-pro',
      generationConfig: {
        temperature: 0.1,
        topP: 0.8,
        topK: 40,
      },
    });
  }

  /**
   * Filters grounding chunks to only include Etsy URLs
   */
  private filterEtsyUrls(urls: string[]): string[] {
    return urls.filter(url => {
      try {
        const urlObj = new URL(url);
        return urlObj.hostname === 'etsy.com' || urlObj.hostname === 'www.etsy.com';
      } catch {
        return false;
      }
    });
  }

  /**
   * Parses JSON response with fallback handling
   */
  private parseJSONResponse(text: string): KeywordAnalysisResult {
    // Try to extract JSON from markdown code blocks
    const jsonMatch = text.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/);
    const jsonString = jsonMatch ? jsonMatch[1] : text;

    try {
      const parsed = JSON.parse(jsonString);
      return this.validateAndNormalizeResponse(parsed);
    } catch (error) {
      console.error('JSON parsing error:', error);
      // Return a safe fallback structure
      return this.getFallbackResponse();
    }
  }

  /**
   * Validates and normalizes the response structure
   */
  private validateAndNormalizeResponse(data: any): KeywordAnalysisResult {
    return {
      score: typeof data.score === 'number' ? Math.max(0, Math.min(100, data.score)) : 50,
      searchVolumeLabel: typeof data.searchVolumeLabel === 'string' ? data.searchVolumeLabel : 'N/A',
      competitionLabel: typeof data.competitionLabel === 'string' ? data.competitionLabel : 'Unknown',
      trendData: Array.isArray(data.trendData) ? data.trendData : this.generateDefaultTrendData(),
      relatedKeywords: Array.isArray(data.relatedKeywords) ? data.relatedKeywords : [],
      marketLeaders: Array.isArray(data.marketLeaders) ? data.marketLeaders : [],
      generatedTitles: Array.isArray(data.generatedTitles) ? data.generatedTitles : [],
      dataSources: [],
    };
  }

  /**
   * Generates default trend data if missing
   */
  private generateDefaultTrendData(): Array<{ month: string; value: number }> {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months.map(month => ({ month, value: 100 }));
  }

  /**
   * Returns a safe fallback response
   */
  private getFallbackResponse(): KeywordAnalysisResult {
    return {
      score: 50,
      searchVolumeLabel: 'Unable to calculate',
      competitionLabel: 'Unknown',
      trendData: this.generateDefaultTrendData(),
      relatedKeywords: [],
      marketLeaders: [],
      generatedTitles: [],
      dataSources: [],
    };
  }

  /**
   * Analyzes a keyword using Gemini with Google Search grounding
   */
  async analyzeKeyword(keyword: string): Promise<KeywordAnalysisResult> {
    try {
      const searchQuery = `site:etsy.com ${keyword}`;
      const userPrompt = `Analyze the keyword "${keyword}" for Etsy SEO. 

IMPORTANT: You MUST use the googleSearch tool to search for: "${searchQuery}"

After retrieving the search results, analyze the snippets and metadata to extract:
- Search volume estimates from "bought", "favorites", or "reviews" mentions
- Competition level from result counts
- Product titles and prices from snippets
- Related keywords from search suggestions
- Seasonal trends based on product type

Perform evidence-based analysis and return the JSON format specified.`;

      const prompt = `${SYSTEM_PROMPT}\n\n${userPrompt}`;

      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();

      // Extract grounding chunks (URLs) from the response
      const groundingMetadata = response.groundingMetadata;
      let dataSources: string[] = [];
      
      if (groundingMetadata?.groundingChunks) {
        const allUrls: string[] = [];
        
        // Handle different possible structures of grounding chunks
        for (const chunk of groundingMetadata.groundingChunks) {
          // Try different possible paths for the URL
          const uri = 
            chunk.groundingChunk?.web?.uri ||
            chunk.web?.uri ||
            chunk.uri ||
            (typeof chunk === 'string' ? chunk : null);
          
          if (uri && typeof uri === 'string') {
            allUrls.push(uri);
          }
        }
        
        dataSources = this.filterEtsyUrls(allUrls);
      }

      // Parse the JSON response
      const analysisResult = this.parseJSONResponse(text);
      
      // Add filtered data sources
      analysisResult.dataSources = dataSources;

      return analysisResult;
    } catch (error) {
      console.error('Error analyzing keyword:', error);
      throw new Error(`Failed to analyze keyword: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}

