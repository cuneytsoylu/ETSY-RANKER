# EtsyRanker AI - Keyword Research & SEO Tool

A fully functional Etsy keyword research and SEO analysis tool built with React, Tailwind CSS, and Google Gemini AI.

## Features

- **Evidence-Based Analysis**: All metrics are derived from actual Etsy search results using Google Search grounding
- **AI-Powered Insights**: Leverages Google Gemini 2.5 Flash with Google Search tool for intelligent analysis
- **Comprehensive Metrics**: Get SEO scores, search volumes, competition levels, and trend data
- **Title Optimization**: AI-generated SEO-optimized titles based on top-performing patterns
- **Competitor Analysis**: View top competitor titles and prices from real Etsy listings
- **Trend Visualization**: Interactive charts showing keyword seasonality
- **Related Keywords**: Discover long-tail keywords with detailed metrics (Volume, CPC, CTR, Competition)
- **Data Source Transparency**: See the actual Etsy URLs used for analysis

## Tech Stack

- **React 18** with TypeScript
- **Tailwind CSS** for styling (Orange/Slate color palette)
- **Recharts** for data visualization
- **Google Gemini API** (@google/generative-ai)
- **Lucide React** for icons
- **Vite** for build tooling

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Set up environment variables:**
   - Copy `.env.example` to `.env`
   - Get your Google Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey)
   - Add your API key to `.env`:
     ```
     VITE_GOOGLE_GENAI_API_KEY=your_api_key_here
     ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```

4. **Build for production:**
   ```bash
   npm run build
   ```

## How It Works

1. **Search Constraint**: The AI uses `site:etsy.com` to perform deep scraping simulation
2. **Evidence-Based Calculation**: Metrics are derived from actual search snippets (e.g., "1k+ bought" → volume estimate)
3. **No Hallucinations**: Temperature set to 0.1 for deterministic, analytical outputs
4. **URL Filtering**: Only Etsy URLs from grounding chunks are included in data sources
5. **Structured Output**: Returns JSON with scores, volumes, trends, keywords, titles, and market leaders

## Project Structure

```
src/
├── components/          # React components
│   ├── Header.tsx
│   ├── SearchInput.tsx
│   ├── MetricCards.tsx
│   ├── TitleAnalysis.tsx
│   ├── TrendChart.tsx
│   ├── KeywordTable.tsx
│   └── DataSources.tsx
├── services/           # Business logic
│   └── geminiService.ts
├── types/              # TypeScript types
│   └── index.ts
├── App.tsx             # Main app component
├── main.tsx            # Entry point
└── index.css           # Global styles
```

## Usage

1. Enter a keyword in the search box (e.g., "handmade jewelry", "vintage poster")
2. Click "Analyze" to start the analysis
3. View comprehensive metrics, trends, and insights
4. Review AI-recommended titles and competitor analysis
5. Explore related keywords and data sources

## Important Notes

- The tool requires a valid Google Gemini API key with access to the Google Search grounding feature
- Analysis may take 10-30 seconds depending on API response time
- All data is derived from real Etsy search results, ensuring accuracy
- The tool filters out non-Etsy URLs to maintain data quality

## License

MIT

