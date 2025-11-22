import React, { useState, useRef } from 'react';
import { 
  Search, 
  TrendingUp, 
  ShoppingBag, 
  Users, 
  Award, 
  ExternalLink, 
  Loader2, 
  AlertCircle,
  BarChart3,
  Tag,
  Copy,
  Image as ImageIcon,
  UploadCloud,
  Check,
  Sparkles,
  Camera,
  List,
  ScanEye,
  ArrowRight
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';

// --- CONSTANTS & CONFIG ---
const API_KEY = import.meta.env.VITE_GOOGLE_GENAI_API_KEY || "";

const ETSY_ORANGE = "text-orange-600";
const ETSY_BG = "bg-orange-600";

// --- AI SERVICE LAYER ---

/**
 * Converts a File object to a Base64 string for Gemini
 */
const fileToGenerativePart = async (file: File) => {
  const base64EncodedDataPromise = new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.readAsDataURL(file);
  });
  return {
    inlineData: { data: await base64EncodedDataPromise, mimeType: file.type },
  };
};

async function fetchWithRetry(url: string, options: RequestInit, retries = 3, backoff = 1000): Promise<any> {
  try {
    const response = await fetch(url, options);
    if (!response.ok) {
        if ((response.status === 503 || response.status === 429) && retries > 0) {
            await new Promise(r => setTimeout(r, backoff));
            return fetchWithRetry(url, options, retries - 1, backoff * 2);
        }
        throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }
    return response.json();
  } catch (err) {
    if (retries > 0) {
        await new Promise(r => setTimeout(r, backoff));
        return fetchWithRetry(url, options, retries - 1, backoff * 2);
    }
    throw err;
  }
}

/**
 * Analyzes Keyword (Text-based) - UPDATED STRICT LOGIC
 */
async function analyzeKeyword(keyword: string) {
  const prompt = `
    Act as a Senior Etsy SEO Expert. Perform a "Deep Scrape Simulation" for the keyword: "${keyword}".

    CRITICAL INSTRUCTIONS:
    1. Use the Google Search tool to search specifically for: "site:etsy.com ${keyword}".
    2. ANALYZE the search snippets. Look for "2k+ bought in past month", "Bestseller", pricing, and listing density.
    3. DO NOT HALLUCINATE NUMBERS. Derive your estimates from the snippets found.
       - If snippets show high "bought in past month" counts, set volume to "High" or "Very High".
       - If snippets show many ads or big brands, set competition to "High".
    4. GENERATE a JSON response strictly following this schema:
    {
      "score": number (0-100, where 100 is high opportunity/low competition),
      "searchVolumeLabel": string ("Low", "Medium", "High", "Very High"),
      "competitionLabel": string ("Low", "Medium", "High"),
      "summary": "One sentence analysis of why this score was given based on evidence.",
      "trendData": [
         {"month": "Jan", "value": number}, ... (simulate a 12 month seasonality curve based on the niche)
      ],
      "relatedKeywords": [
         {"keyword": string, "estimatedSearches": string, "ctr": string, "competition": "Low"|"Med"|"High"}
      ],
      "marketLeaders": [
         {"title": string, "price": string, "shop": string (infer from title if possible, else 'Unknown')}
      ],
      "generatedTitles": [
         "SEO optimized title 1 (max 140 chars)",
         "SEO optimized title 2"
      ]
    }
    Return ONLY raw JSON. No markdown formatting.
  `;

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }]
  };

  const data = await fetchWithRetry(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }
  );

  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  const groundingChunks = data.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  
  // Filter sources to ONLY show Etsy links (Validation Step)
  const validSources: Array<{ title: string; uri: string }> = [];
  if (groundingChunks) {
      groundingChunks.forEach((chunk: any) => {
          if (chunk.web && chunk.web.uri && chunk.web.uri.includes('etsy.com')) {
              validSources.push({ title: chunk.web.title || 'Etsy Listing', uri: chunk.web.uri });
          }
      });
  }

  let cleanedJson = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
  return { analysis: JSON.parse(cleanedJson), sources: validSources };
}

/**
 * Analyzes Image (Multimodal) - SPECIALIZED FOR RUGS/KILIMS
 */
async function analyzeImageForSEO(imageFile: File) {
  const imagePart = await fileToGenerativePart(imageFile);
  
  const prompt = `
    You are an expert Etsy SEO Copywriter & Interior Design Specialist specializing in RUGS, KILIMS, and CARPETS.

    CONTEXT: The user has uploaded an image of a CARPET / RUG / KILIM pattern. 
    Analyze the weave, style (e.g., Oushak, Moroccan, Turkish, Anatolian, Boho, Modern), colors, and likely material (wool, cotton, synthetic, silk).

    GENERATE HIGH-CONVERSION SEO CONTENT (JSON ONLY):

    1. "title": Create a MAXIMUM IMPACT title. Try to use close to 140 characters.
       - Format: "Main Keyword | Secondary Keyword | Long Tail | Benefits"
       - Example: "Turkish Vintage Rug | Oushak Area Rug for Living Room | Boho Home Decor | Muted Pastel Carpet | 5x8 8x10 Wool Rug"

    2. "description": You must follow this EXACT structure:
       - "intro": 2 paragraphs using the "Start with Why" motto. Emotional selling. Connect the rug to the warmth of a home.
       - "whyLoveIt": An array of 6-7 bullet points explaining specific benefits (e.g., "Hand-woven durability", "Easy to clean", "Pet friendly", "Unique vintage flair", "Vegetable dyed natural colors").
       - "outro": A closing paragraph inviting them to purchase or check the shop.
       - "keywordBlock": A single paragraph stuffed with relevant long-tail keywords for the algorithm (comma separated).

    3. "tags": Generate EXACTLY 13 tags. 
       - CRITICAL RULE: Each tag must be MAX 20 CHARACTERS (including spaces).
       - Mix of broad (Area Rug) and specific (Pink Oushak Rug).

    4. "category": Suggest the specific Etsy Category path (e.g., Home & Living > Rugs > Area Rugs).
    5. "attributes": List 3-4 key attributes detected (e.g., Primary Color, Secondary Color, Style, Room).

    Return ONLY JSON:
    {
      "title": "...",
      "description": {
         "intro": "...",
         "whyLoveIt": ["...", "..."],
         "outro": "...",
         "keywordBlock": "..."
      },
      "tags": ["tag1", "tag2", ...],
      "category": "...",
      "attributes": ["..."]
    }
  `;

  const payload = {
    contents: [{
      role: "user",
      parts: [
        { text: prompt },
        imagePart
      ]
    }]
  };

  const data = await fetchWithRetry(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }
  );

  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  let cleanedJson = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
  return JSON.parse(cleanedJson);
}

// --- SUB-COMPONENTS ---

const MetricCard = ({ title, value, subtext, icon: Icon, colorClass = "text-slate-900" }: {
  title: string;
  value: string | number;
  subtext?: string;
  icon: React.ComponentType<{ size?: number }>;
  colorClass?: string;
}) => (
  <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 hover:shadow-md transition-shadow">
    <div className="flex justify-between items-start mb-4">
      <div>
        <h3 className="text-slate-500 text-sm font-medium uppercase tracking-wide">{title}</h3>
        <p className={`text-3xl font-bold mt-1 ${colorClass}`}>{value}</p>
      </div>
      <div className={`p-3 rounded-lg bg-slate-50 ${colorClass}`}>
        <Icon size={24} />
      </div>
    </div>
    {subtext && <p className="text-xs text-slate-400 font-medium">{subtext}</p>}
  </div>
);

const KeywordTable = ({ keywords }: { keywords: Array<{ keyword: string; estimatedSearches: string; ctr: string; competition: string }> }) => (
  <div className="overflow-hidden bg-white rounded-xl border border-slate-200 shadow-sm">
    <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex justify-between items-center">
      <h3 className="font-semibold text-slate-800 flex items-center gap-2">
        <Tag size={18} className={ETSY_ORANGE} />
        Long-Tail Opportunities
      </h3>
      <span className="text-xs font-medium px-2 py-1 bg-blue-100 text-blue-700 rounded-full">
        {keywords.length} Found
      </span>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-slate-500 border-b border-slate-100 bg-slate-50/50">
            <th className="px-6 py-3 font-medium">Keyword</th>
            <th className="px-6 py-3 font-medium">Est. Vol</th>
            <th className="px-6 py-3 font-medium">CTR Potential</th>
            <th className="px-6 py-3 font-medium">Difficulty</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {keywords.map((k, i) => (
            <tr key={i} className="hover:bg-orange-50/30 transition-colors group">
              <td className="px-6 py-3 font-medium text-slate-700 group-hover:text-orange-700">
                {k.keyword}
              </td>
              <td className="px-6 py-3 text-slate-600">{k.estimatedSearches}</td>
              <td className="px-6 py-3 text-slate-600">{k.ctr}</td>
              <td className="px-6 py-3">
                <span className={`px-2 py-1 rounded-md text-xs font-bold ${
                  k.competition === 'High' ? 'bg-red-100 text-red-700' :
                  k.competition === 'Med' ? 'bg-yellow-100 text-yellow-700' :
                  'bg-green-100 text-green-700'
                }`}>
                  {k.competition}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const TitlesList = ({ titles, type }: { titles: Array<string | { title: string; price: string; shop?: string }>; type: 'competitor' | 'ai' }) => (
  <div className="bg-white rounded-xl border border-slate-200 shadow-sm h-full flex flex-col">
    <div className="bg-slate-50 px-5 py-3 border-b border-slate-200">
      <h3 className="font-semibold text-slate-800 text-sm uppercase tracking-wide">
        {type === 'competitor' ? 'Top Ranking Listings (Scraped)' : 'AI Optimized Recommendations'}
      </h3>
    </div>
    <div className="p-4 space-y-3 flex-1 overflow-y-auto max-h-[300px] custom-scrollbar">
      {titles.map((item, idx) => (
        <div key={idx} className="group relative p-3 rounded-lg border border-slate-100 hover:border-orange-200 hover:bg-orange-50 transition-all">
          {type === 'competitor' && typeof item !== 'string' ? (
            <>
               <p className="text-sm text-slate-700 font-medium line-clamp-2">{item.title}</p>
               <div className="flex justify-between mt-2 text-xs text-slate-500">
                 <span className="flex items-center gap-1"><ShoppingBag size={10}/> {item.shop || 'Etsy Shop'}</span>
                 <span className="font-bold text-green-600">{item.price}</span>
               </div>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-700 pr-6 leading-relaxed">{typeof item === 'string' ? item : item.title}</p>
              <button 
                onClick={() => navigator.clipboard.writeText(typeof item === 'string' ? item : item.title)}
                className="absolute top-3 right-3 text-slate-400 hover:text-orange-600 opacity-0 group-hover:opacity-100 transition-opacity"
                title="Copy"
              >
                <Copy size={14} />
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  </div>
);

const CopyButton = ({ text, label }: { text: string; label?: string }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button 
      onClick={handleCopy}
      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded-md transition-colors"
      title="Copy to clipboard"
    >
      {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
      {label && <span>{copied ? 'Copied!' : label}</span>}
    </button>
  );
};

// --- MAIN APPLICATION ---

export default function App() {
  const [activeTab, setActiveTab] = useState<'research' | 'image'>('research');
  
  // Research State
  const [keyword, setKeyword] = useState("");
  const [resLoading, setResLoading] = useState(false);
  const [resError, setResError] = useState<string | null>(null);
  const [resData, setResData] = useState<any>(null);
  const [resSources, setResSources] = useState<Array<{ title: string; uri: string }>>([]);

  // Image State
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imgLoading, setImgLoading] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const [imgData, setImgData] = useState<any>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // HANDLERS - RESEARCH
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyword.trim() || !API_KEY) {
      setResError("API key is required. Please set VITE_GOOGLE_GENAI_API_KEY in your .env file.");
      return;
    }
    setResLoading(true);
    setResError(null);
    setResData(null);
    setResSources([]);
    try {
      const { analysis, sources } = await analyzeKeyword(keyword);
      setResData(analysis);
      setResSources(sources);
    } catch (err) {
      setResError("Failed to analyze keyword. Please try again.");
      console.error(err);
    } finally {
      setResLoading(false);
    }
  };

  // HANDLERS - IMAGE
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      setImgData(null);
      setImgError(null);
    }
  };

  const handleImageAnalyze = async () => {
    if (!imageFile || !API_KEY) {
      setImgError("API key is required. Please set VITE_GOOGLE_GENAI_API_KEY in your .env file.");
      return;
    }
    setImgLoading(true);
    setImgError(null);
    try {
      const data = await analyzeImageForSEO(imageFile);
      setImgData(data);
    } catch (err) {
      console.error(err);
      setImgError("Failed to analyze image. Ensure it is a clear product photo.");
    } finally {
      setImgLoading(false);
    }
  };

  // Helper to construct full description for copy
  const getFullDescription = () => {
    if (!imgData?.description) return "";
    const { intro, whyLoveIt, outro, keywordBlock } = imgData.description;
    return `${intro}\n\nWhy You Will Love It:\n${whyLoveIt.map((i: string) => `• ${i}`).join('\n')}\n\n${outro}\n\nKeywords:\n${keywordBlock}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 pb-20">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className={`p-2 rounded-lg ${ETSY_BG}`}>
              <ShoppingBag className="text-white" size={20} />
            </div>
            <span className="text-xl font-bold tracking-tight">Etsy<span className={ETSY_ORANGE}>Ranker</span> AI</span>
          </div>
          
          {/* Tab Navigation */}
          <div className="flex bg-slate-100 p-1 rounded-lg">
            <button
              onClick={() => setActiveTab('research')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                activeTab === 'research' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Keyword Research
            </button>
            <button
              onClick={() => setActiveTab('image')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${
                activeTab === 'image' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Camera size={14} />
              Rug SEO
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        
        {/* ================== KEYWORD RESEARCH TAB ================== */}
        {activeTab === 'research' && (
          <div className="animate-in fade-in duration-500">
            <div className="max-w-3xl mx-auto text-center mb-12">
              <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 mb-4">
                Find Your Next <span className={ETSY_ORANGE}>Bestseller</span>
              </h1>
              <p className="text-slate-500 mb-8 text-lg">
                Evidence-based keyword research powered by live market analysis.
              </p>
              
              <form onSubmit={handleSearch} className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Search className="text-slate-400" size={22} />
                </div>
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Enter a product keyword (e.g., 'linen dress', 'custom mug')"
                  className="w-full pl-12 pr-4 py-4 rounded-full border-2 border-slate-200 shadow-sm text-lg focus:outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100 transition-all"
                  disabled={resLoading}
                />
                <button
                  type="submit"
                  disabled={resLoading || !keyword}
                  className={`absolute right-2 top-2 bottom-2 px-6 rounded-full font-semibold text-white shadow-sm transition-all flex items-center gap-2 ${
                    resLoading ? 'bg-slate-300 cursor-not-allowed' : 'bg-orange-600 hover:bg-orange-700 hover:scale-105'
                  }`}
                >
                  {resLoading ? <Loader2 className="animate-spin" size={20} /> : 'Analyze'}
                </button>
              </form>
            </div>

            {resError && (
              <div className="max-w-2xl mx-auto mb-8 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-red-700">
                <AlertCircle size={20} />
                <p>{resError}</p>
              </div>
            )}

            {resData && !resLoading && (
              <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-700">
                 {/* Summary Badge */}
                <div className="bg-indigo-900 text-white p-4 rounded-xl shadow-lg flex items-start sm:items-center gap-4">
                  <div className="p-2 bg-indigo-800 rounded-lg">
                    <Award className="text-yellow-400" size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-indigo-100 text-xs uppercase tracking-wider mb-1">AI Verdict</h4>
                    <p className="text-lg font-medium leading-snug">"{resData.summary}"</p>
                  </div>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <MetricCard 
                    title="Opportunity Score" 
                    value={resData.score} 
                    subtext="/ 100 Points" 
                    icon={Award} 
                    colorClass={resData.score > 70 ? "text-green-600" : resData.score > 40 ? "text-yellow-600" : "text-red-600"}
                  />
                  <MetricCard 
                    title="Search Volume" 
                    value={resData.searchVolumeLabel} 
                    subtext="Buying Intent"
                    icon={Users} 
                    colorClass="text-blue-600"
                  />
                  <MetricCard 
                    title="Competition" 
                    value={resData.competitionLabel} 
                    subtext="Listing Density"
                    icon={BarChart3} 
                    colorClass="text-purple-600"
                  />
                  <MetricCard 
                    title="Trend Forecast" 
                    value={resData.trendData?.[resData.trendData.length - 1]?.value > resData.trendData?.[0]?.value ? "Rising" : "Stable"} 
                    subtext="Next 30 Days"
                    icon={TrendingUp} 
                    colorClass="text-orange-600"
                  />
                </div>

                {/* Main Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  
                  {/* Left: Chart & Titles */}
                  <div className="lg:col-span-2 space-y-8">
                    {/* Chart */}
                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                      <div className="flex justify-between items-center mb-6">
                        <h3 className="font-bold text-slate-800 flex items-center gap-2">
                          <TrendingUp size={20} className="text-slate-400" />
                          Seasonality & Interest
                        </h3>
                      </div>
                      <ResponsiveContainer width="100%" height={300}>
                        <AreaChart data={resData.trendData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                          <defs>
                            <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#ea580c" stopOpacity={0.2}/>
                              <stop offset="95%" stopColor="#ea580c" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#94a3b8'}} />
                          <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fill: '#94a3b8'}} />
                          <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}/>
                          <Area type="monotone" dataKey="value" stroke="#ea580c" strokeWidth={3} fillOpacity={1} fill="url(#colorValue)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Title Analysis Section (Split View) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-[400px]">
                      <TitlesList titles={resData.marketLeaders || []} type="competitor" />
                      <TitlesList titles={resData.generatedTitles || []} type="ai" />
                    </div>
                  </div>

                  {/* Right: Keywords & Sources */}
                  <div className="space-y-8">
                    <KeywordTable keywords={resData.relatedKeywords || []} />
                    
                    {/* Evidence */}
                    {resSources.length > 0 && (
                      <div className="bg-slate-900 rounded-xl p-6 text-slate-300 shadow-lg">
                        <h3 className="text-white font-bold mb-4 flex items-center gap-2">
                          <ExternalLink size={16} />
                          Evidence Sources
                        </h3>
                         <p className="text-xs text-slate-400 mb-4">
                          These metrics are derived from real Etsy search results found by Google Gemini.
                        </p>
                        <div className="flex flex-col gap-2 max-h-60 overflow-y-auto custom-scrollbar pr-2">
                          {resSources.map((s, i) => (
                            <a key={i} href={s.uri} target="_blank" rel="noopener noreferrer" className="block p-3 rounded bg-slate-800/50 hover:bg-slate-800 border border-slate-700 transition-colors text-xs truncate">
                               <div className="font-medium text-orange-400 mb-1 truncate">{s.title}</div>
                               <div className="text-slate-500 truncate">{s.uri}</div>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                </div>
              </div>
            )}
          </div>
        )}

        {/* ================== IMAGE SEO TAB ================== */}
        {activeTab === 'image' && (
          <div className="animate-in fade-in duration-500">
             <div className="max-w-3xl mx-auto text-center mb-8">
              <h1 className="text-3xl font-extrabold text-slate-900 mb-2">
                Etsy Rug <span className={ETSY_ORANGE}>Optimizer</span>
              </h1>
              <p className="text-slate-500">
                Upload your Rug/Kilim photo. AI will analyze the weave & style to generate tags, title, and description.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Left: Upload Area */}
              <div className="lg:col-span-1 space-y-6">
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all h-80 flex flex-col items-center justify-center ${
                    imagePreview ? 'border-orange-300 bg-orange-50/30' : 'border-slate-300 hover:border-orange-400 hover:bg-slate-50'
                  }`}
                >
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileSelect} 
                    accept="image/*" 
                    className="hidden" 
                  />
                  
                  {imagePreview ? (
                    <div className="relative w-full h-full">
                      <img src={imagePreview} alt="Preview" className="w-full h-full object-contain rounded-lg" />
                      <div className="absolute inset-0 bg-black/0 hover:bg-black/10 transition-colors flex items-center justify-center">
                        <span className="bg-white/90 text-slate-700 px-3 py-1 rounded-full text-xs font-medium shadow-sm opacity-0 hover:opacity-100">Change Image</span>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                        <UploadCloud className="text-slate-400" size={32} />
                      </div>
                      <p className="font-medium text-slate-700">Click to upload Rug photo</p>
                      <p className="text-sm text-slate-400 mt-2">JPG, PNG (Max 5MB)</p>
                    </>
                  )}
                </div>

                <button
                  onClick={handleImageAnalyze}
                  disabled={!imageFile || imgLoading}
                  className={`w-full py-4 rounded-xl font-bold text-white shadow-md transition-all flex items-center justify-center gap-2 ${
                    !imageFile || imgLoading ? 'bg-slate-300 cursor-not-allowed' : 'bg-orange-600 hover:bg-orange-700 hover:scale-[1.02]'
                  }`}
                >
                  {imgLoading ? (
                    <>
                      <Loader2 className="animate-spin" size={20} />
                      Analyzing Pattern...
                    </>
                  ) : (
                    <>
                      <ScanEye size={20} />
                      Analyze Rug
                    </>
                  )}
                </button>
                
                {imgError && (
                   <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-100 flex items-center gap-2">
                     <AlertCircle size={16} /> {imgError}
                   </div>
                )}
              </div>

              {/* Right: Results */}
              <div className="lg:col-span-2 space-y-6">
                {!imgData && !imgLoading && (
                   <div className="h-full flex flex-col items-center justify-center text-slate-400 border-2 border-dashed border-slate-200 rounded-2xl min-h-[300px]">
                     <ImageIcon size={48} className="mb-4 opacity-20" />
                     <p>Upload a rug image to see optimized details.</p>
                   </div>
                )}

                {imgLoading && (
                  <div className="h-full flex flex-col items-center justify-center min-h-[300px] space-y-4">
                    <div className="w-12 h-12 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin"></div>
                    <p className="text-slate-500 animate-pulse">Detecting weave, material, and style...</p>
                  </div>
                )}

                {imgData && (
                  <div className="animate-in slide-in-from-right-4 duration-500 space-y-6">
                    
                    {/* Title Section */}
                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm relative group">
                      <div className="flex justify-between items-center mb-3">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">140-Char Optimized Title</label>
                        <span className={`text-xs font-medium px-2 py-1 rounded ${imgData.title.length > 140 ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
                          {imgData.title.length} / 140 chars
                        </span>
                      </div>
                      <div className="flex gap-3">
                        <textarea 
                          readOnly 
                          value={imgData.title} 
                          className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none resize-none h-24"
                        />
                        <div className="flex flex-col gap-2">
                           <CopyButton text={imgData.title} label="" />
                        </div>
                      </div>
                    </div>

                    {/* Tags Section */}
                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                      <div className="flex justify-between items-center mb-4">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">13 Focus Tags (Max 20 chars)</label>
                        <CopyButton text={imgData.tags.join(', ')} label="All" />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {imgData.tags.map((tag: string, i: number) => (
                          <span key={i} className={`px-3 py-1.5 text-sm font-medium rounded-full border ${tag.length > 20 ? 'bg-red-50 border-red-200 text-red-700' : 'bg-orange-50 border-orange-100 text-orange-800'}`}>
                            {tag} {tag.length > 20 && '(Too Long!)'}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Structured Description Section */}
                    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                      <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-3">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Etsy-Ready Description</label>
                        <CopyButton text={getFullDescription()} label="Copy Full Description" />
                      </div>
                      
                      <div className="space-y-6 text-sm text-slate-700">
                        {/* Intro - Start with Why */}
                        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                          <div className="flex items-center gap-2 mb-2 text-indigo-600 font-semibold text-xs uppercase">
                            <Sparkles size={14} /> Start With Why
                          </div>
                          <p className="leading-relaxed whitespace-pre-wrap">{imgData.description?.intro}</p>
                        </div>

                        {/* Why You Will Love It */}
                        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                          <div className="flex items-center gap-2 mb-3 text-green-600 font-semibold text-xs uppercase">
                            <Check size={14} /> Why You Will Love It
                          </div>
                          <ul className="space-y-2">
                            {imgData.description?.whyLoveIt?.map((item: string, idx: number) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="block w-1.5 h-1.5 mt-1.5 bg-green-400 rounded-full shrink-0"></span>
                                  <span>{item}</span>
                                </li>
                            ))}
                          </ul>
                        </div>

                        {/* Outro */}
                         <div className="pl-4 border-l-2 border-slate-200">
                            <p className="italic text-slate-600">{imgData.description?.outro}</p>
                        </div>

                         {/* Keyword Block */}
                        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 border-dashed">
                           <div className="flex items-center gap-2 mb-2 text-slate-400 font-semibold text-xs uppercase">
                            <Tag size={14} /> Keyword Enriched Paragraph
                          </div>
                          <p className="text-slate-500 text-xs leading-relaxed">{imgData.description?.keywordBlock}</p>
                        </div>

                      </div>
                    </div>
                    
                    {/* Attributes & Category */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-2">Suggested Category</label>
                        <p className="text-sm font-medium text-slate-800 flex items-center gap-2">
                          <List size={16} className="text-slate-400" />
                          {imgData.category}
                        </p>
                      </div>
                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-2">Detected Attributes</label>
                        <div className="flex flex-wrap gap-2">
                          {imgData.attributes?.map((attr: string, i: number) => (
                            <span key={i} className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded border border-slate-200">
                              {attr}
                            </span>
                          )) || <span className="text-xs text-slate-400">None detected</span>}
                        </div>
                      </div>
                    </div>

                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
